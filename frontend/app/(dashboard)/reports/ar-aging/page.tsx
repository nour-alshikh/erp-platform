'use client';

import { useArAging } from '@/lib/hooks/useReports';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';

const bucketLabels: Record<string, string> = {
  current: msg('Current'),
  '1_30':  msg('1–30 Days'),
  '31_60': msg('31–60 Days'),
  '61_90': msg('61–90 Days'),
  over_90: msg('90+ Days'),
};

const bucketColors: Record<string, string> = {
  current: 'bg-success/10 border-success/25',
  '1_30':  'bg-warning/5 border-warning/20',
  '31_60': 'bg-warning/15 border-warning/35',
  '61_90': 'bg-destructive/10 border-destructive/25',
  over_90: 'bg-destructive/20 border-destructive/40',
};

const bucketTextColors: Record<string, string> = {
  current: 'text-success',
  '1_30':  'text-warning',
  '31_60': 'text-warning',
  '61_90': 'text-destructive',
  over_90: 'text-destructive',
};

function agingBadge(days: number) {
  if (days <= 0)  return <Badge variant="secondary">{t('Current')}</Badge>;
  if (days <= 30) return <Badge variant="outline">{t('{days}d', { days: formatNumber(days) })}</Badge>;
  if (days <= 60) return <Badge className="border-warning/25 bg-warning/10 text-warning">{t('{days}d', { days: formatNumber(days) })}</Badge>;
  if (days <= 90) return <Badge variant="destructive">{t('{days}d', { days: formatNumber(days) })}</Badge>;
  return <Badge variant="destructive">{t('{days}d overdue', { days: formatNumber(days) })}</Badge>;
}

export default function ArAgingPage() {
  const { data, isLoading, refetch } = useArAging();

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('AR Aging Report')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="ar-aging" />
          <Button variant="outline" onClick={() => refetch()}><Icon name="sync" />{t('Refresh')}</Button>
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('AR Aging Report')}</h1>

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : data ? (
        <>
          {/* Bucket summary */}
          <div className="grid grid-cols-5 gap-3">
            {Object.entries(data.buckets ?? {}).map(([key, val]: [string, any]) => (
              <div key={key} className={`border rounded-xl p-3 ${bucketColors[key]}`}>
                <p className="text-xs font-medium text-muted-foreground">{t(bucketLabels[key])}</p>
                <p className={`text-lg font-bold mt-1 ${bucketTextColors[key]}`}>{formatCents(val)}</p>
              </div>
            ))}
          </div>

          {/* Total */}
          <div className="flex justify-between items-center border rounded-xl px-4 py-3 bg-card">
            <span className="font-semibold">{t('Total Outstanding AR')}</span>
            <span className="text-xl font-bold">{formatCents(data.total)}</span>
          </div>

          {/* Detail table */}
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Customer')}</TableHead>
                  <TableHead>{t('Invoice #')}</TableHead>
                  <TableHead>{t('Due Date')}</TableHead>
                  <TableHead>{t('Overdue')}</TableHead>
                  <TableHead className="text-end">{t('Balance Due')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows?.length ? data.rows.map((r: any, i: number) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{r.customer_name}</TableCell>
                    <TableCell className="font-mono text-sm">{r.invoice_number}</TableCell>
                    <TableCell className="text-sm">{formatDate(r.due_date)}</TableCell>
                    <TableCell>{agingBadge(r.days_overdue)}</TableCell>
                    <TableCell className="text-end font-semibold text-destructive">
                      {formatCents(r.balance_due)}
                      {r.currency && <span className="block text-xs font-normal text-muted-foreground">{formatCents(r.currency_due, r.currency)}</span>}
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableEmpty colSpan={5}>
                      {t('No outstanding receivables.')}
                    </TableEmpty>
                )}
              </TableBody>
            </Table>
          </div>
        </>
      ) : null}
    </div>
  );
}
