'use client';

import { useState } from 'react';
import { useBalanceSheet } from '@/lib/hooks/useReports';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate, today } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';


function Section({ title, totalLabel, rows, total, color }: {
  title: string;
  totalLabel: string;
  rows: any[];
  total: number;
  color: 'blue' | 'red' | 'purple';
}) {
  const colors = {
    blue:   { head: 'text-info',   total: 'text-info' },
    red:    { head: 'text-destructive',     total: 'text-destructive' },
    purple: { head: 'text-tertiary', total: 'text-tertiary' },
  };
  return (
    <section>
      <h2 className={`text-lg font-semibold mb-2 ${colors[color].head}`}>{title}</h2>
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
              <td className={`px-4 py-2 text-end font-bold ${colors[color].total}`}>{formatCents(total)}</td>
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
      <div className="flex items-end gap-3 print:hidden">
        <div>
          <label className="text-sm font-medium mb-1 block">{t('As of Date')}</label>
          <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="w-40" />
        </div>
        <Button onClick={() => setQuery(asOf)} loading={isFetching}>
          <Icon name="analytics" />{isFetching ? t('Loading…') : t('Run Report')}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground print:text-center">{t('As of: {asOfDate}', { asOfDate: formatDate(data.as_of_date) })}</p>

          {/* Summary */}
          <div className="grid grid-cols-3 gap-4">
            <div className="border rounded-xl p-4 bg-info/10">
              <p className="text-sm text-muted-foreground">{t('Total Assets')}</p>
              <p className="text-2xl font-bold text-info">{formatCents(data.assets)}</p>
            </div>
            <div className="border rounded-xl p-4 bg-destructive/10">
              <p className="text-sm text-muted-foreground">{t('Total Liabilities')}</p>
              <p className="text-2xl font-bold text-destructive">{formatCents(data.liabilities)}</p>
            </div>
            <div className="border rounded-xl p-4 bg-tertiary/10">
              <p className="text-sm text-muted-foreground">{t('Total Equity')}</p>
              <p className="text-2xl font-bold text-tertiary">{formatCents(data.equity)}</p>
            </div>
          </div>

          {/* Accounting equation check */}
          <div className={`flex items-center gap-2 text-sm px-4 py-2 rounded-lg border ${isBalanced ? 'bg-success/10 border-success/25 text-success' : 'bg-destructive/10 border-destructive/25 text-destructive'}`}>
            <span className="font-mono">{t('Assets ({assets}) = Liabilities ({liabilities}) + Equity ({equity})', { assets: formatCents(data.assets), liabilities: formatCents(data.liabilities), equity: formatCents(data.equity) })}</span>
            <span className="ms-auto font-bold">{isBalanced ? t('✓ Balanced') : t('✗ Out of balance')}</span>
          </div>

          <Section title={t('Assets')} totalLabel={t('Total Assets')} rows={assetRows}     total={data.assets}      color="blue"   />
          <Section title={t('Liabilities')} totalLabel={t('Total Liabilities')} rows={liabilityRows} total={data.liabilities} color="red"    />
          <Section title={t('Equity')} totalLabel={t('Total Equity')} rows={equityRows}    total={data.equity}      color="purple" />
        </>
      ) : null}
    </div>
  );
}
