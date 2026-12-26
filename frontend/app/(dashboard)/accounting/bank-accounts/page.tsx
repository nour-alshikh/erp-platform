'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import type { BankAccount } from '@/lib/api/bank';
import type { Account } from '@/lib/types/accounting';
import { useAccounts } from '@/lib/hooks/useAccounting';
import { useBankAccounts, useSaveBankAccount } from '@/lib/hooks/useBank';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { formatDate } from '@/lib/utils/dates';
import { t } from '@/lib/i18n';
import { Field, FormPanel, SelectField, apiError } from '@/components/forms';
import { PermissionGate } from '@/components/layout/PermissionGate';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

const emptyForm = { account_id: '', name: '', bank_name: '', account_number: '', iban: '' };

export default function BankAccountsPage() {
  const { data: banks, isLoading, isError } = useBankAccounts();
  const { data: accounts } = useAccounts() as { data?: Account[] };
  const save = useSaveBankAccount();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [form, setForm] = useState(emptyForm);

  const linked = new Set(banks?.map((b) => b.account_id));
  // 1010 is the cash drawer.
  const free = (accounts ?? []).filter((a) => a.is_cash && a.is_active && a.code !== '1010' && !linked.has(a.id));
  const set = (changes: Partial<typeof emptyForm>) => setForm({ ...form, ...changes });

  function open(bank: BankAccount | null) {
    setEditing(bank);
    setForm(bank
      ? { account_id: '', name: bank.name, bank_name: bank.bank_name ?? '', account_number: bank.account_number ?? '', iban: bank.iban ?? '' }
      : emptyForm);
    setShowForm(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const details = { bank_name: form.bank_name || null, account_number: form.account_number || null, iban: form.iban || null };
    save.mutate({ id: editing?.id ?? null, data: form.account_id ? { account_id: Number(form.account_id), ...details } : { name: form.name, ...details } }, {
      onSuccess: () => { toast.success(editing ? t('Bank account updated') : t('Bank account added')); setShowForm(false); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{t('Bank Accounts')}</h1>
          <p className="text-sm text-muted-foreground">{t('Import the statement of the bank and check that it agrees with your books.')}</p>
        </div>
        <PermissionGate permission="create-accounting">
          <Button onClick={() => open(null)}><Icon name="add_card" />{t('New Bank Account')}</Button>
        </PermissionGate>
      </div>

      {showForm && (
        <FormPanel title={editing ? t('Edit Bank Account') : t('New Bank Account')} onSubmit={handleSubmit}
          onCancel={() => setShowForm(false)} pending={save.isPending}>
          {!editing && free.length > 0 && (
            <Field name="account_id" label={t('Account')} className="sm:col-span-2" hint={t('Choose an account if you already use one for this bank')}>
              <SelectField value={form.account_id} onChange={(e) => set({ account_id: e.target.value })}>
                <option value="">{t('Add a new account to the chart of accounts')}</option>
                {free.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
              </SelectField>
            </Field>
          )}
          {!form.account_id && (
            <Field name="name" label={t('Name')} required hint={t('What you call it, as it will show in receipts and payments')}>
              <Input value={form.name} maxLength={255} onChange={(e) => set({ name: e.target.value })} required />
            </Field>
          )}
          <Field name="bank_name" label={t('Bank name')}>
            <Input value={form.bank_name} maxLength={255} onChange={(e) => set({ bank_name: e.target.value })} />
          </Field>
          <Field name="account_number" label={t('Account number')}>
            <Input value={form.account_number} maxLength={50} dir="ltr" onChange={(e) => set({ account_number: e.target.value })} />
          </Field>
          <Field name="iban" label={t('IBAN')}>
            <Input value={form.iban} maxLength={34} dir="ltr" onChange={(e) => set({ iban: e.target.value })} />
          </Field>
        </FormPanel>
      )}

      {isLoading && <p className="text-muted-foreground">{t('Loading…')}</p>}
      {isError && <p className="text-destructive">{t('Could not load the bank accounts. Reload the page.')}</p>}
      {banks && (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Account')}</TableHead>
                <TableHead>{t('Bank')}</TableHead>
                <TableHead className="text-end">{t('Balance in the books')}</TableHead>
                <TableHead>{t('Reconciled up to')}</TableHead>
                <TableHead>{t('Lines without a match')}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {banks.length ? banks.map((bank) => (
                <TableRow key={bank.id}>
                  <TableCell className="font-medium">
                    <Link href={`/accounting/bank-accounts/${bank.id}`} className="font-medium text-brand underline-offset-4 hover:underline">{bank.code} · {bank.name}</Link>
                    {!bank.is_active && <StatusBadge status="inactive" className="ms-2" />}
                  </TableCell>
                  <TableCell>
                    {bank.bank_name ?? '—'}
                    {bank.account_number && <span className="block text-xs text-muted-foreground"><bdi>{bank.account_number}</bdi></span>}
                  </TableCell>
                  <TableCell className="text-end font-medium">{formatCents(bank.balance)}</TableCell>
                  <TableCell>{formatDate(bank.reconciled_to)}</TableCell>
                  <TableCell>
                    {bank.unmatched_lines > 0 ? <Badge variant="warning">{formatNumber(bank.unmatched_lines)}</Badge> : '—'}
                  </TableCell>
                  <TableCell className="text-end">
                    <PermissionGate permission="edit-accounting">
                      <IconButton icon="edit" label={t('Edit')} onClick={() => open(bank)} />
                    </PermissionGate>
                  </TableCell>
                </TableRow>
              )) : (
                <TableEmpty colSpan={6}>{t('No bank accounts yet.')}</TableEmpty>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
