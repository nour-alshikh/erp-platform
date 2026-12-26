'use client';

import { useArAging } from '@/lib/hooks/useReports';
import { formatCents } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { AgingBadge } from '@/components/reports/AgingBadge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty,
} from '@/components/ui/table';
import { Icon, type IconName } from '@/components/ui/icon';
import { StatCard, TotalCard, type StatTone } from '@/components/ui/stat-card';
import { StatsSkeleton, TableSkeleton, TotalSkeleton, Waiting } from '@/components/ui/skeletons';

const bucketLabels: Record<string, string> = {
  current: msg('Current'),
  '1_30':  msg('1–30 Days'),
  '31_60': msg('31–60 Days'),
  '61_90': msg('61–90 Days'),
  over_90: msg('90+ Days'),
};

const bucketLooks: Record<string, { icon: IconName; tone: StatTone }> = {
  current: { icon: 'check_circle', tone: 'green' },
  '1_30':  { icon: 'schedule', tone: 'amber' },
  '31_60': { icon: 'schedule', tone: 'amber' },
  '61_90': { icon: 'error', tone: 'red' },
  over_90: { icon: 'error', tone: 'red' },
};

export default function ArAgingPage() {
  const { data, isLoading, refetch } = useArAging();

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('AR Aging Report')}</h1>
        <div className="flex flex-wrap gap-1">
          <ExportButtons name="ar-aging" />
          <Button variant="outline" onClick={() => refetch()}><Icon name="sync" />{t('Refresh')}</Button>
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('AR Aging Report')}</h1>

      {isLoading ? (
        <Waiting className="space-y-6">
          <StatsSkeleton count={5} className="grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" />
          <TotalSkeleton />
          <TableSkeleton cols="tttbn" />
        </Waiting>
      ) : data ? (
        <>
          {/* Bucket summary */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 print:grid-cols-5">
            {Object.entries(data.buckets ?? {}).map(([key, val]: [string, any]) => (
              <StatCard key={key} label={t(bucketLabels[key])} value={formatCents(val)} {...bucketLooks[key]} />
            ))}
          </div>

          {/* Total */}
          <TotalCard label={t('Total Outstanding AR')} value={formatCents(data.total)} />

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
                    <TableCell><AgingBadge days={r.days_overdue} /></TableCell>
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
