'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Filters } from '@/lib/api/list';
import type { Period, Statement, StatementRow } from '@/lib/api/vouchers';
import { formatCents } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { PeriodSkeleton, TableSkeleton, Waiting } from '@/components/ui/skeletons';

/** Empty dates: the API uses the current financial year up to today, and the inputs show what it used. */
export const thisYear = (): Period => ({ from: '', to: '' });

const kindLabel = {
  invoice: msg('Invoice'),
  bill: msg('Vendor bill'),
  voucher: msg('Voucher'),
  voucher_cancelled: msg('Voucher cancelled'),
  invoice_cancelled: msg('Invoice cancelled'),
  credit_note: msg('Return (credit note)'),
  debit_note: msg('Return (debit note)'),
  credit_note_cancelled: msg('Return cancelled'),
  debit_note_cancelled: msg('Return cancelled'),
  exchange_difference: msg('Exchange difference'),
};

function rowLink(row: StatementRow, accounting: boolean): string | null {
  // Whoever can see a customer or vendor statement can open its returns.
  if (row.kind?.startsWith('credit_note')) return `/sales/returns/${row.id}`;
  if (row.kind?.startsWith('debit_note')) return `/purchasing/returns/${row.id}`;
  if (!accounting) return null;
  if (row.entry_id) return `/accounting/journal-entries/${row.entry_id}`;
  return row.kind?.startsWith('voucher') ? `/accounting/vouchers/${row.id}` : null;
}

/** Opening balance, movements with a running balance, closing balance. Used by the ledger and the statements. */
export function StatementView({
  title,
  subtitle,
  note,
  period,
  onPeriodChange,
  filters,
  exportName,
  exportFilters,
  data,
  loading,
  error,
  linkRows = true,
  formatBalance = (cents) => formatCents(cents),
}: {
  title: string;
  subtitle?: string;
  note?: string;
  period: Period;
  onPeriodChange: (period: Period) => void;
  filters?: ReactNode;
  exportName: string;
  /** Whose statement it is; the period is added. */
  exportFilters: Filters;
  data?: Statement;
  loading: boolean;
  error?: boolean;
  /** Off when the user may not open accounting pages. */
  linkRows?: boolean;
  formatBalance?: (cents: number) => string;
}) {
  const from = period.from || data?.from_date || '';
  const to = period.to || data?.to_date || '';

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="font-medium">{subtitle}</p>}
          {note && <p className="text-sm text-muted-foreground print:hidden">{note}</p>}
        </div>
        <div className="flex gap-1 print:hidden">
          <ExportButtons name={exportName} filters={{ ...exportFilters, from, to }} disabled={!data} />
          <Button variant="outline" onClick={() => window.print()} disabled={!data}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>

      <div className="flex items-end gap-3 flex-wrap print:hidden">
        {filters}
        <label className="text-sm font-medium space-y-1">
          <span className="block">{t('From')}</span>
          <Input type="date" className="w-40" value={from} max={to} onChange={(e) => onPeriodChange({ from: e.target.value, to })} />
        </label>
        <label className="text-sm font-medium space-y-1">
          <span className="block">{t('To')}</span>
          <Input type="date" className="w-40" value={to} min={from} onChange={(e) => onPeriodChange({ from, to: e.target.value })} />
        </label>
      </div>

      {loading ? (
        <Waiting className="space-y-6"><PeriodSkeleton /><TableSkeleton cols="tttnnn" rows={6} foot /></Waiting>
      ) : error ? (
        <p className="text-destructive">{t('Could not load the statement. Check the dates and try again.')}</p>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground">{t('Period: {fromDate} to {toDate}', { fromDate: formatDate(data.from_date), toDate: formatDate(data.to_date) })}</p>
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Date')}</TableHead>
                  <TableHead>{t('Reference')}</TableHead>
                  <TableHead>{t('Description')}</TableHead>
                  <TableHead className="text-end">{t('Debit')}</TableHead>
                  <TableHead className="text-end">{t('Credit')}</TableHead>
                  <TableHead className="text-end">{t('Balance')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="bg-muted/30">
                  <TableCell colSpan={5} className="font-medium">{t('Opening balance')}</TableCell>
                  <TableCell className="text-end font-medium">{formatBalance(data.opening_balance)}</TableCell>
                </TableRow>
                {data.rows.map((row, i) => {
                  const href = rowLink(row, linkRows);
                  const reference = row.reference ?? (row.entry_id ? `#${row.entry_id}` : '—');
                  return (
                    <TableRow key={i}>
                      <TableCell>{formatDate(row.date)}</TableCell>
                      <TableCell className="font-mono text-sm">
                        {href ? <Link href={href} className="font-medium text-brand underline-offset-4 hover:underline">{reference}</Link> : reference}
                      </TableCell>
                      <TableCell>{row.kind ? t(kindLabel[row.kind]) : row.description ?? '—'}</TableCell>
                      <TableCell className="text-end">{row.debit ? formatCents(row.debit) : '—'}</TableCell>
                      <TableCell className="text-end">{row.credit ? formatCents(row.credit) : '—'}</TableCell>
                      <TableCell className="text-end">{formatBalance(row.balance)}</TableCell>
                    </TableRow>
                  );
                })}
                {!data.rows.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-6">{t('No movements in this period.')}</TableCell>
                  </TableRow>
                )}
                <TableRow className="bg-muted/30 font-bold">
                  <TableCell colSpan={3}>{t('Closing balance')}</TableCell>
                  <TableCell className="text-end">{formatCents(data.total_debit)}</TableCell>
                  <TableCell className="text-end">{formatCents(data.total_credit)}</TableCell>
                  <TableCell className="text-end">{formatBalance(data.closing_balance)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </>
      ) : null}
    </div>
  );
}
