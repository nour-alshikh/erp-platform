'use client';

import { formatDate } from '@/lib/utils/dates';
import { msg, t, term } from '@/lib/i18n';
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
  voucher:         { label: msg('Voucher'),        permission: 'view-accounting', href: (id) => `/accounting/vouchers/${id}` },
  invoice:         { label: msg('Sales invoice'),  permission: 'view-sales',      href: () => '/sales/invoices' },
  credit_note:     { label: msg('Sales return'),    permission: 'view-sales',      href: (id) => `/sales/returns/${id}` },
  debit_note:      { label: msg('Purchase return'), permission: 'view-purchasing', href: (id) => `/purchasing/returns/${id}` },
  pos_return:      { label: msg('POS return'),      permission: 'use-pos',         href: () => '/pos/sessions' },
  grn:             { label: msg('Goods received'), permission: 'view-purchasing', href: () => '/purchasing/grn' },
  pos_transaction: { label: msg('POS sale'),       permission: 'use-pos',         href: () => '/pos/sessions' },
  opening_balance: { label: msg('Opening balances'), permission: 'view-accounting', href: () => '/accounting/opening-balances' },
  fixed_asset:     { label: msg('Fixed asset'), permission: 'view-accounting', href: (id) => `/assets/fixed-assets/${id}` },
  owned_asset:     { label: msg('Fixed asset'), permission: 'view-accounting', href: (id) => `/assets/fixed-assets/${id}` },
  asset_disposal:  { label: msg('Fixed asset sold or scrapped'), permission: 'view-accounting', href: (id) => `/assets/fixed-assets/${id}` },
  depreciation_run: { label: msg('Depreciation'), permission: 'view-accounting', href: () => '/assets/depreciation' },
  manufacturing_order: { label: msg('Manufacturing order'), permission: 'view-inventory', href: (id) => `/manufacturing/orders/${id}` },
  payroll_run:     { label: msg('Payroll'),        permission: 'view-hr',         href: () => '/hr/payroll' },
};

export default function JournalEntryPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = usePermissions();
  const { data: entry, isLoading } = useJournalEntry(Number(id)) as { data?: JournalEntry; isLoading: boolean };

  if (isLoading) return <p className="text-muted-foreground">{t('Loading…')}</p>;
  if (!entry) return <p className="text-destructive">{t('Journal entry not found.')}</p>;

  const hasBranches = entry.lines.some((line) => line.branch);
  const source = entry.source && sources[entry.source.type];

  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/accounting/journal-entries" className="text-sm text-muted-foreground hover:underline print:hidden">
        {t('Back to journal entries')}
      </Link>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">{t('Journal Entry {reference}', { reference: entry.reference ?? `#${entry.id}` })}</h1>
        <Badge variant={entry.status === 'posted' ? 'default' : 'secondary'}>{term(entry.status)}</Badge>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 border rounded-xl p-4 text-sm bg-card">
        <div><dt className="text-muted-foreground">{t('Date')}</dt><dd className="font-medium">{formatDate(entry.date)}</dd></div>
        <div><dt className="text-muted-foreground">{t('Type')}</dt><dd className="font-medium capitalize">{term(entry.type)}</dd></div>
        <div><dt className="text-muted-foreground">{t('Description')}</dt><dd className="font-medium">{entry.description ?? '—'}</dd></div>
        <div>
          <dt className="text-muted-foreground">{t('Created from')}</dt>
          <dd className="font-medium">
            {source && entry.source ? (
              hasPermission(source.permission)
                ? <Link href={source.href(entry.source.id)} className="font-medium text-brand underline-offset-4 hover:underline">{t(source.label)} {entry.reference}</Link>
                : `${t(source.label)} ${entry.reference ?? ''}`
            ) : entry.type === 'manual' ? t('Manual or stock adjustment') : '—'}
          </dd>
        </div>
      </dl>

      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Account')}</TableHead>
              <TableHead>{t('Description')}</TableHead>
              {hasBranches && <TableHead>{t('Branch')}</TableHead>}
              <TableHead className="text-end">{t('Debit')}</TableHead>
              <TableHead className="text-end">{t('Credit')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entry.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell>
                  <Link href={`/accounting/ledger?account_id=${line.account_id}`} className="font-medium text-brand underline-offset-4 hover:underline">
                    {line.account?.code} · {line.account?.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{line.description ?? '—'}</TableCell>
                {hasBranches && <TableCell>{line.branch?.name ?? '—'}</TableCell>}
                <TableCell className="text-end">{line.debit ? formatCents(line.debit) : '—'}</TableCell>
                <TableCell className="text-end">{line.credit ? formatCents(line.credit) : '—'}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-muted/30 font-bold">
              <TableCell colSpan={hasBranches ? 3 : 2}>{t('Totals')}</TableCell>
              <TableCell className="text-end">{formatCents(entry.total_debit)}</TableCell>
              <TableCell className="text-end">{formatCents(entry.total_credit)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
