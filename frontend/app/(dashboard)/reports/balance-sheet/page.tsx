'use client';

import { useState } from 'react';
import { useBalanceSheet } from '@/lib/hooks/useReports';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate, today } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Field } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { StatCard } from '@/components/ui/stat-card';
import { Notice } from '@/components/ui/notice';
import { Card } from '@/components/ui/card';
import { PeriodSkeleton, SectionSkeleton, StatsSkeleton, TextSkeleton, Waiting } from '@/components/ui/skeletons';

function Section({ title, totalLabel, rows, total }: {
  title: string;
  totalLabel: string;
  rows: any[];
  total: number;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-2">{title}</h2>
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">{t('Code')}</TableHead>
              <TableHead>{t('Account')}</TableHead>
              <TableHead className="text-end">{t('Balance')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length ? rows.map((r: any, i: number) => (
              <TableRow key={i}>
                <TableCell className="font-mono text-sm">{r.code}</TableCell>
                <TableCell>{r.name}</TableCell>
                <TableCell className="text-end font-medium">{formatCents(r.balance)}</TableCell>
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground py-4">{t('No entries.')}</TableCell>
              </TableRow>
            )}
          </TableBody>
          <tfoot className="border-t bg-muted/30">
            <tr>
              <td colSpan={2} className="px-4 py-2 font-bold text-sm">{totalLabel}</td>
              <td className="px-4 py-2 text-end font-bold">{formatCents(total)}</td>
            </tr>
          </tfoot>
        </Table>
      </div>
    </section>
  );
}

export default function BalanceSheetPage() {
  const [asOf,  setAsOf]  = useState(today());
  const [query, setQuery] = useState(today());

  const { data, isLoading, isFetching } = useBalanceSheet(query);

  const assetRows     = data?.rows?.filter((r: any) => r.type === 'asset')     ?? [];
  const liabilityRows = data?.rows?.filter((r: any) => r.type === 'liability') ?? [];
  const equityRows    = data?.rows?.filter((r: any) => r.type === 'equity')    ?? [];

  const isBalanced = data && data.assets === data.liabilities + data.equity;

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('Balance Sheet')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="balance-sheet" filters={{ as_of: query }} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('Balance Sheet')}</h1>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <Field label={t('As of Date')}>
          <DateField value={asOf} onChange={(e) => setAsOf(e.target.value)} className="w-40" />
        </Field>
        <Button onClick={() => setQuery(asOf)} loading={isFetching}>
          <Icon name="analytics" />{isFetching ? t('Loading…') : t('Run Report')}
        </Button>
      </div>

      {isLoading ? (
        <Waiting className="space-y-6">
          <PeriodSkeleton />
          <StatsSkeleton count={3} className="sm:grid-cols-3" />
          <Card className="space-y-1 p-4"><TextSkeleton className="w-24" /><TextSkeleton className="w-4/5" /></Card>
          {[t('Assets'), t('Liabilities'), t('Equity')].map((title) => <SectionSkeleton key={title} title={title} cols="ctn" rows={3} foot />)}
        </Waiting>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground print:text-center">{t('As of: {asOfDate}', { asOfDate: formatDate(data.as_of_date) })}</p>

          {/* Summary */}
          <div className="grid gap-4 sm:grid-cols-3 print:grid-cols-3">
            <StatCard label={t('Total Assets')} value={formatCents(data.assets)} icon="account_balance" tone="teal" />
            <StatCard label={t('Total Liabilities')} value={formatCents(data.liabilities)} icon="receipt_long" tone="orange" />
            <StatCard label={t('Total Equity')} value={formatCents(data.equity)} icon="savings" tone="indigo" />
          </div>

          {/* Accounting equation check */}
          <Notice tone={isBalanced ? 'success' : 'destructive'} title={isBalanced ? t('Balanced') : t('Out of balance')}>
            <p>{t('Assets ({assets}) = Liabilities ({liabilities}) + Equity ({equity})', { assets: formatCents(data.assets), liabilities: formatCents(data.liabilities), equity: formatCents(data.equity) })}</p>
          </Notice>

          <Section title={t('Assets')} totalLabel={t('Total Assets')} rows={assetRows}     total={data.assets} />
          <Section title={t('Liabilities')} totalLabel={t('Total Liabilities')} rows={liabilityRows} total={data.liabilities} />
          <Section title={t('Equity')} totalLabel={t('Total Equity')} rows={equityRows}    total={data.equity} />
        </>
      ) : null}
    </div>
  );
}
