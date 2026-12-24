'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Period, Statement, StatementRow } from '@/lib/api/vouchers';
import { formatCents } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Empty dates: the API uses the current financial year up to today, and the inputs show what it used. */
export const thisYear = (): Period => ({ from: '', to: '' });

const kindLabel = {
  invoice: 'Invoice',
  bill: 'Vendor bill',
  voucher: 'Voucher',
  voucher_cancelled: 'Voucher cancelled',
  invoice_cancelled: 'Invoice cancelled',
  credit_note: 'Return (credit note)',
  debit_note: 'Return (debit note)',
};

function rowLink(row: StatementRow, accounting: boolean): string | null {
  // Whoever can see a customer or vendor statement can open its returns.
  if (row.kind === 'credit_note') return `/sales/returns/${row.id}`;
  if (row.kind === 'debit_note') return `/purchasing/returns/${row.id}`;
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
        <Button variant="outline" className="print:hidden" onClick={() => window.print()} disabled={!data}>Print</Button>
      </div>

      <div className="flex items-end gap-3 flex-wrap print:hidden">
        {filters}
        <label className="text-sm font-medium space-y-1">
          <span className="block">From</span>
          <Input type="date" className="w-40" value={from} max={to} onChange={(e) => onPeriodChange({ from: e.target.value, to })} />
        </label>
        <label className="text-sm font-medium space-y-1">
          <span className="block">To</span>
          <Input type="date" className="w-40" value={to} min={from} onChange={(e) => onPeriodChange({ from, to: e.target.value })} />
        </label>
      </div>

      {loading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-destructive">Could not load the statement. Check the dates and try again.</p>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground">Period: {data.from_date} to {data.to_date}</p>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="bg-muted/30">
                  <TableCell colSpan={5} className="font-medium">Opening balance</TableCell>
                  <TableCell className="text-right font-medium">{formatBalance(data.opening_balance)}</TableCell>
                </TableRow>
                {data.rows.map((row, i) => {
                  const href = rowLink(row, linkRows);
                  const reference = row.reference ?? (row.entry_id ? `#${row.entry_id}` : '—');
                  return (
                    <TableRow key={i}>
                      <TableCell>{row.date}</TableCell>
                      <TableCell className="font-mono text-sm">
                        {href ? <Link href={href} className="underline underline-offset-4">{reference}</Link> : reference}
                      </TableCell>
                      <TableCell>{row.kind ? kindLabel[row.kind] : row.description ?? '—'}</TableCell>
                      <TableCell className="text-right">{row.debit ? formatCents(row.debit) : '—'}</TableCell>
                      <TableCell className="text-right">{row.credit ? formatCents(row.credit) : '—'}</TableCell>
                      <TableCell className="text-right">{formatBalance(row.balance)}</TableCell>
                    </TableRow>
                  );
                })}
                {!data.rows.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-6">No movements in this period.</TableCell>
                  </TableRow>
                )}
                <TableRow className="bg-muted/30 font-bold">
                  <TableCell colSpan={3}>Closing balance</TableCell>
                  <TableCell className="text-right">{formatCents(data.total_debit)}</TableCell>
                  <TableCell className="text-right">{formatCents(data.total_credit)}</TableCell>
                  <TableCell className="text-right">{formatBalance(data.closing_balance)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </>
      ) : null}
    </div>
  );
}
