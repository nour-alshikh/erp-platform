'use client';

import { useState } from 'react';
import Link from 'next/link';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { OpeningAccount, OpeningChoices, OpeningDocument } from '@/lib/api/opening';
import { useOpeningChoices, useOpeningStatus, useSaveOpeningBalances } from '@/lib/hooks/useOpeningBalances';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Field, apiError, today } from '@/components/forms';
import { DocumentRows, StockRows, cents, stockValue, type DocumentRow, type StockRow } from '@/components/accounting/OpeningRows';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { FieldSkeleton, PageSkeleton, SectionSkeleton, TextSkeleton, Waiting } from '@/components/ui/skeletons';

const typeLabel = { asset: msg('You own'), liability: msg('You owe'), equity: msg('Equity'), income: msg('Income this year'), expense: msg('Expenses this year') };

/** Assets and expenses are normally debit balances; the rest are credit. */
const isDebit = (account: OpeningAccount) => account.type === 'asset' || account.type === 'expense';

const toDocuments = (rows: DocumentRow[]): OpeningDocument[] => rows.map((r) => ({
  party_id: Number(r.party), number: r.number.trim() || null, date: r.date, due_date: r.due || null, amount: cents(r.amount),
}));

export default function OpeningBalancesPage() {
  const { hasPermission } = usePermissions();
  const canSave = hasPermission('manage-journals');
  const { data: status, isLoading } = useOpeningStatus();
  const { data: choices } = useOpeningChoices(canSave && status?.is_saved === false);

  if (isLoading) return (
    <PageSkeleton title={t('Opening Balances')} note={<TextSkeleton className="h-3 w-96" />} className="max-w-5xl">
      <Card className="space-y-2"><TextSkeleton line="h-6" className="w-72" /><TextSkeleton className="w-36" /></Card>
    </PageSkeleton>
  );
  if (!status) return <p className="text-destructive">{t('Could not load the opening balances.')}</p>;

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Opening Balances')}</h1>
        <p className="text-sm text-muted-foreground">{t('What the business owned and owed on the day it started using this system. Saved once.')}</p>
      </div>

      {status.is_saved ? (
        <Card className="space-y-2">
          <p className="font-medium">{t('Opening balances were saved as of {date}.', { date: formatDate(status.date) })}</p>
          {status.journal_entry_id && (
            <Link className="font-medium text-brand underline-offset-4 hover:underline text-sm" href={`/accounting/journal-entries/${status.journal_entry_id}`}>{t('See the opening entry')}</Link>
          )}
        </Card>
      ) : !canSave ? (
        <p>{t('Opening balances are not saved yet. You do not have permission to enter them.')}</p>
      ) : !choices ? (
        <Waiting className="space-y-8">
          <Card className="space-y-1"><TextSkeleton className="w-4/5" /><TextSkeleton className="w-full" /></Card>
          <FieldSkeleton hint className="max-w-52" />
          <SectionSkeleton title={t('Accounts')} cols="ctti" />
        </Waiting>
      ) : (
        <OpeningForm choices={choices} />
      )}
    </div>
  );
}

function OpeningForm({ choices }: { choices: OpeningChoices }) {
  const save = useSaveOpeningBalances();
  const [date, setDate] = useState(today());
  const [balances, setBalances] = useState<Record<number, string>>({});
  const [invoices, setInvoices] = useState<DocumentRow[]>([]);
  const [bills, setBills] = useState<DocumentRow[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);

  const sumOf = (type: OpeningAccount['type']) =>
    choices.accounts.filter((a) => a.type === type).reduce((sum, a) => sum + cents(balances[a.id] ?? ''), 0);
  const sumDocuments = (rows: DocumentRow[]) => rows.reduce((sum, r) => sum + cents(r.amount), 0);

  const owned = sumOf('asset') + sumDocuments(invoices) + stock.reduce((sum, r) => sum + stockValue(r), 0);
  const owed = sumOf('liability') + sumDocuments(bills);
  const other = sumOf('equity') + sumOf('income') - sumOf('expense');
  const ownerEquity = owned - owed - other;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const accounts = choices.accounts
      .map((a) => ({ account_id: a.id, amount: cents(balances[a.id] ?? '') * (isDebit(a) ? 1 : -1) }))
      .filter((a) => a.amount !== 0)
      .map((a) => ({ account_id: a.account_id, debit: Math.max(a.amount, 0), credit: Math.max(-a.amount, 0) }));

    if (!accounts.length && !invoices.length && !bills.length && !stock.length) { toast.error(t('Enter at least one balance')); return; }
    if (!(await confirm({ title: t('Save the opening balances as of {date}?', { date: formatDate(date) }), text: t('You own: {owned}\nYou owe: {owed}\nOwner equity: {ownerEquity}\n\nThis can be done only once and cannot be edited afterwards.', { owned: formatCents(owned), owed: formatCents(owed), ownerEquity: formatCents(ownerEquity) }), action: t('Save'), icon: 'save' }))) return;

    save.mutate({
      date, accounts,
      invoices: toDocuments(invoices),
      bills: toDocuments(bills),
      stock: stock.map((r) => ({ product_id: Number(r.product), warehouse_id: Number(r.warehouse), qty: Number(r.qty), unit_cost: cents(r.cost) })),
    }, {
      onSuccess: () => toast.success(t('Opening balances saved')),
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <Notice>
        <p>{t('Add your customers, vendors, products and warehouses first, because you choose from them here.')}</p>
        <p>{t('If you already recorded capital or stock by hand, do not enter the same amounts again: these balances are added to what is recorded.')}</p>
      </Notice>

      <Field name="date" label={t('Opening date')} required className="max-w-52" hint={t('Enter the balances at the end of this day')}>
        <DateField value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
      </Field>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('Accounts')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('Cash, bank, loans and so on. Leave an account empty if it had nothing. Use a minus sign for the opposite, such as a bank overdraft.')}
        </p>
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow><TableHead className="w-24">{t('Code')}</TableHead><TableHead>{t('Account')}</TableHead><TableHead>{t('Kind')}</TableHead><TableHead className="w-48">{t('Balance')}</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {choices.accounts.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-sm">{a.code}</TableCell>
                  <TableCell>{a.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{t(typeLabel[a.type])}</TableCell>
                  <TableCell>
                    <Input type="number" money step="0.01" aria-label={t('Balance of {name}', { name: a.name })} value={balances[a.id] ?? ''}
                      onChange={(e) => setBalances({ ...balances, [a.id]: e.target.value })} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <DocumentRows kind="customer" parties={choices.customers} openingDate={date} rows={invoices} onChange={setInvoices} />
      <DocumentRows kind="vendor" parties={choices.vendors} openingDate={date} rows={bills} onChange={setBills} />
      <StockRows products={choices.products} warehouses={choices.warehouses} rows={stock} onChange={setStock} />

      <Card className="space-y-4">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div><dt className="text-muted-foreground">{t('You own')}</dt><dd className="text-lg font-semibold">{formatCents(owned)}</dd></div>
          <div><dt className="text-muted-foreground">{t('You owe')}</dt><dd className="text-lg font-semibold">{formatCents(owed)}</dd></div>
          {other !== 0 && <div><dt className="text-muted-foreground">{t('Other equity and profit')}</dt><dd className="text-lg font-semibold">{formatCents(other)}</dd></div>}
          <div><dt className="text-muted-foreground">{t('Owner equity (calculated)')}</dt><dd className="text-lg font-semibold">{formatCents(ownerEquity)}</dd></div>
        </dl>
        <Button type="submit" loading={save.isPending}><Icon name="save" />{save.isPending ? t('Saving…') : t('Save opening balances')}</Button>
      </Card>
    </form>
  );
}
