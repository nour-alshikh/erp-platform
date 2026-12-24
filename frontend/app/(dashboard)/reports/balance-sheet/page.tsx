'use client';

import { useState } from 'react';
import { useBalanceSheet } from '@/lib/hooks/useReports';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

function today() { return new Date().toISOString().slice(0, 10); }

function Section({ title, totalLabel, rows, total, color }: {
  title: string;
  totalLabel: string;
  rows: any[];
  total: number;
  color: 'blue' | 'red' | 'purple';
}) {
  const colors = {
    blue:   { head: 'text-blue-700 dark:text-blue-400',   total: 'text-blue-700' },
    red:    { head: 'text-red-700 dark:text-red-400',     total: 'text-red-700' },
    purple: { head: 'text-purple-700 dark:text-purple-400', total: 'text-purple-700' },
  };
  return (
    <section>
      <h2 className={`text-lg font-semibold mb-2 ${colors[color].head}`}>{title}</h2>
      <div className="border rounded-lg overflow-hidden">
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
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-2xl font-bold">{t('Balance Sheet')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="balance-sheet" filters={{ as_of: query }} />
          <Button variant="outline" onClick={() => window.print()}>{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('Balance Sheet')}</h1>

      {/* Filters */}
      <div className="flex items-end gap-3 print:hidden">
        <div>
          <label className="text-sm font-medium mb-1 block">{t('As of Date')}</label>
          <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="w-40" />
        </div>
        <Button onClick={() => setQuery(asOf)} disabled={isFetching}>
          {isFetching ? t('Loading…') : t('Run Report')}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground print:text-center">{t('As of: {asOfDate}', { asOfDate: formatDate(data.as_of_date) })}</p>

          {/* Summary */}
          <div className="grid grid-cols-3 gap-4">
            <div className="border rounded-xl p-4 bg-blue-50 dark:bg-blue-950/20">
              <p className="text-sm text-muted-foreground">{t('Total Assets')}</p>
              <p className="text-2xl font-bold text-blue-700 dark:text-blue-400">{formatCents(data.assets)}</p>
            </div>
            <div className="border rounded-xl p-4 bg-red-50 dark:bg-red-950/20">
              <p className="text-sm text-muted-foreground">{t('Total Liabilities')}</p>
              <p className="text-2xl font-bold text-red-700 dark:text-red-400">{formatCents(data.liabilities)}</p>
            </div>
            <div className="border rounded-xl p-4 bg-purple-50 dark:bg-purple-950/20">
              <p className="text-sm text-muted-foreground">{t('Total Equity')}</p>
              <p className="text-2xl font-bold text-purple-700 dark:text-purple-400">{formatCents(data.equity)}</p>
            </div>
          </div>

          {/* Accounting equation check */}
          <div className={`flex items-center gap-2 text-sm px-4 py-2 rounded-lg border ${isBalanced ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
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
