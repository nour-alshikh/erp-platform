'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { JournalEntry } from '@/lib/types/accounting';
import { useJournalEntry } from '@/lib/hooks/useAccounting';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatCents } from '@/lib/utils/money';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Where each kind of source document can be seen, and who may open it. */
const sources: Record<string, { label: string; permission: string; href: (id: number) => string }> = {
  voucher:         { label: 'Voucher',        permission: 'view-accounting', href: (id) => `/accounting/vouchers/${id}` },
  invoice:         { label: 'Sales invoice',  permission: 'view-sales',      href: () => '/sales/invoices' },
  credit_note:     { label: 'Sales return',    permission: 'view-sales',      href: (id) => `/sales/returns/${id}` },
  debit_note:      { label: 'Purchase return', permission: 'view-purchasing', href: (id) => `/purchasing/returns/${id}` },
  pos_return:      { label: 'POS return',      permission: 'use-pos',         href: () => '/pos/sessions' },
  grn:             { label: 'Goods received', permission: 'view-purchasing', href: () => '/purchasing/grn' },
  pos_transaction: { label: 'POS sale',       permission: 'use-pos',         href: () => '/pos/sessions' },
  opening_balance: { label: 'Opening balances', permission: 'view-accounting', href: () => '/accounting/opening-balances' },
  payroll_run:     { label: 'Payroll',        permission: 'view-hr',         href: () => '/hr/payroll' },
};

export default function JournalEntryPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = usePermissions();
  const { data: entry, isLoading } = useJournalEntry(Number(id)) as { data?: JournalEntry; isLoading: boolean };

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!entry) return <p className="text-destructive">Journal entry not found.</p>;

  const source = entry.source && sources[entry.source.type];

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/accounting/journal-entries" className="text-sm text-muted-foreground hover:underline print:hidden">
        Back to journal entries
      </Link>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Journal Entry {entry.reference ?? `#${entry.id}`}</h1>
        <Badge variant={entry.status === 'posted' ? 'default' : 'secondary'}>{entry.status}</Badge>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 border rounded-xl p-4 text-sm">
        <div><dt className="text-muted-foreground">Date</dt><dd className="font-medium">{entry.date}</dd></div>
        <div><dt className="text-muted-foreground">Type</dt><dd className="font-medium capitalize">{entry.type}</dd></div>
        <div><dt className="text-muted-foreground">Description</dt><dd className="font-medium">{entry.description ?? '—'}</dd></div>
        <div>
          <dt className="text-muted-foreground">Created from</dt>
          <dd className="font-medium">
            {source && entry.source ? (
              hasPermission(source.permission)
                ? <Link href={source.href(entry.source.id)} className="underline underline-offset-4">{source.label} {entry.reference}</Link>
                : `${source.label} ${entry.reference ?? ''}`
            ) : entry.type === 'manual' ? 'Manual or stock adjustment' : '—'}
          </dd>
        </div>
      </dl>

      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Debit</TableHead>
              <TableHead className="text-right">Credit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entry.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell>
                  <Link href={`/accounting/ledger?account_id=${line.account_id}`} className="underline underline-offset-4">
                    {line.account?.code} · {line.account?.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{line.description ?? '—'}</TableCell>
                <TableCell className="text-right">{line.debit ? formatCents(line.debit) : '—'}</TableCell>
                <TableCell className="text-right">{line.credit ? formatCents(line.credit) : '—'}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-muted/30 font-bold">
              <TableCell colSpan={2}>Totals</TableCell>
              <TableCell className="text-right">{formatCents(entry.total_debit)}</TableCell>
              <TableCell className="text-right">{formatCents(entry.total_credit)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
