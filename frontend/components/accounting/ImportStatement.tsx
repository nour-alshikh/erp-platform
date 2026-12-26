'use client';

import { FormDialog } from '@/components/ui/dialog';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { BankAccount, ColumnRole, DateOrder, FilePreview } from '@/lib/api/bank';
import { useImportStatement, usePreviewStatement } from '@/lib/hooks/useBank';
import { formatCents, formatNumber, toCents } from '@/lib/utils/money';
import { formatDate } from '@/lib/utils/dates';
import { msg, t } from '@/lib/i18n';
import { Field, SelectField, apiError } from '@/components/forms';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const roleLabel: Record<ColumnRole, string> = {
  date: msg('Date'),
  description: msg('Description'),
  reference: msg('Reference'),
  amount: msg('Amount (minus = money out)'),
  money_in: msg('Money in'),
  money_out: msg('Money out'),
};

const dateOrderLabel: Record<DateOrder, string> = {
  dmy: msg('Day / month / year'),
  mdy: msg('Month / day / year'),
  ymd: msg('Year / month / day'),
};

/** Step 1: the file. Step 2: what its columns are, and the balances that prove nothing is missing. */
export function ImportStatement({ account, onCancel }: { account: BankAccount; onCancel: () => void }) {
  const router = useRouter();
  const previewFile = usePreviewStatement();
  const importFile = useImportStatement();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [roles, setRoles] = useState<Record<number, ColumnRole>>({});
  const [headerRow, setHeaderRow] = useState(0);
  const [dateOrder, setDateOrder] = useState<DateOrder>('dmy');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [opening, setOpening] = useState('');
  const [closing, setClosing] = useState('');

  const last = account.last_statement;
  const width = Math.max(0, ...(preview?.rows.map((row) => row.length) ?? []));

  function choose(chosen: File | undefined) {
    setPreview(null);
    setFile(chosen ?? null);
    if (!chosen) return;
    previewFile.mutate(chosen, {
      onSuccess: (data) => {
        setPreview(data);
        setHeaderRow(data.header_row);
        setDateOrder(data.date_order);
        setRoles(Object.fromEntries(Object.entries(data.columns).map(([role, index]) => [index, role as ColumnRole])));
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  /** A role belongs to one column, so choosing it takes it from the column that had it. */
  function setRole(index: number, role: ColumnRole | '') {
    const next = Object.fromEntries(Object.entries(roles).filter(([i, r]) => Number(i) !== index && r !== role));
    setRoles(role ? { ...next, [index]: role } : next);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !preview) return;
    importFile.mutate({
      file,
      bank_account_id: account.id,
      from_date: last ? undefined : from,
      to_date: to,
      opening_balance: last ? undefined : toCents(opening),
      closing_balance: toCents(closing),
      header_row: headerRow,
      date_order: dateOrder,
      columns: Object.fromEntries(Object.entries(roles).map(([index, role]) => [role, Number(index)])),
    }, {
      onSuccess: (statement) => {
        toast.success(t('Statement imported'));
        router.push(`/accounting/bank-statements/${statement.id}`);
      },
      onError: (err) => toast.error(apiError(err), { duration: 10_000 }),
    });
  }

  return (
    <FormDialog wide title={t('Import statement')} onSubmit={handleSubmit} onCancel={onCancel} submitLabel={t('Import')} pending={importFile.isPending || !preview}>
      <Field label={t('Statement file')} required className="sm:col-span-2" hint={t('Excel (.xlsx) or CSV, as downloaded from the bank')}>
        <input type="file" accept=".csv,.txt,.xlsx" aria-label={t('Statement file')} className="block text-sm" onChange={(e) => choose(e.target.files?.[0])} required />
      </Field>

      {previewFile.isPending && <p className="text-sm text-muted-foreground sm:col-span-2">{t('Reading the file…')}</p>}

      {preview && (
        <>
          <div className="sm:col-span-2 space-y-2">
            <p className="text-sm font-medium">{t('What is in each column?')}</p>
            <p className="text-xs text-muted-foreground">
              {t('Check the choices above the columns. Rows in the file: {count}. The first rows are shown.', { count: formatNumber(preview.total_rows) })}
            </p>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    {Array.from({ length: width }, (_, index) => (
                      <th key={index} className="p-2 font-normal">
                        <SelectField className={cn('min-w-36', roles[index] && '[&>button]:border-ring')} aria-label={t('Column {number}', { number: index + 1 })}
                          value={roles[index] ?? ''} onChange={(e) => setRole(index, e.target.value as ColumnRole | '')}>
                          <option value="">{t('Not used')}</option>
                          {(Object.keys(roleLabel) as ColumnRole[]).map((role) => <option key={role} value={role}>{t(roleLabel[role])}</option>)}
                        </SelectField>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, r) => (
                    <tr key={r} className={cn('border-b last:border-0', r < headerRow && 'text-muted-foreground/50', r === headerRow && 'bg-muted font-medium')}>
                      {Array.from({ length: width }, (_, index) => <td key={index} className="max-w-56 truncate px-3 py-1.5"><bdi>{row[index]}</bdi></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Field name="header_row" label={t('Row of the titles')} hint={t('The movements start after it')}>
            <SelectField value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value))}>
              {preview.rows.map((row, r) => (
                <option key={r} value={r}>{formatNumber(r + 1)} · {row.filter(Boolean).slice(0, 4).join(' | ').slice(0, 60)}</option>
              ))}
            </SelectField>
          </Field>
          <Field name="date_order" label={t('Date format')}>
            <SelectField value={dateOrder} onChange={(e) => setDateOrder(e.target.value as DateOrder)}>
              {(Object.keys(dateOrderLabel) as DateOrder[]).map((order) => <option key={order} value={order}>{t(dateOrderLabel[order])}</option>)}
            </SelectField>
          </Field>

          {last ? (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              {t('This statement starts after {date}, with the closing balance of the one before it: {balance}.', { date: formatDate(last.to_date), balance: formatCents(last.closing_balance) })}
            </p>
          ) : (
            <>
              <Field name="from_date" label={t('Statement starts on')} required>
                <DateField value={from} onChange={(e) => setFrom(e.target.value)} required />
              </Field>
              <Field name="opening_balance" label={t('Opening balance')} required hint={t('The balance on the statement before its first movement')}>
                <Input type="number" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} required />
              </Field>
            </>
          )}
          <Field name="to_date" label={t('Statement ends on')} required>
            <DateField min={last?.to_date ?? from} value={to} onChange={(e) => setTo(e.target.value)} required />
          </Field>
          <Field name="closing_balance" label={t('Closing balance')} required hint={t('The last balance on the statement. The import stops if the movements do not lead to it.')}>
            <Input type="number" step="0.01" value={closing} onChange={(e) => setClosing(e.target.value)} required />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
