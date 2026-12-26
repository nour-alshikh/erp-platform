'use client';

import { useState } from 'react';
import type { SalesGroup, SalesReport, SalesSums } from '@/lib/api/reports';
import { useSalesReport } from '@/lib/hooks/useReports';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { formatDate, formatMonth, today } from '@/lib/utils/dates';
import { msg, t } from '@/lib/i18n';
import { ExportButtons } from '@/components/ExportButtons';
import { Field, SelectField } from '@/components/forms';
import { PaperHeader } from '@/components/layout/PaperHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { PeriodSkeleton, TableSkeleton, Waiting } from '@/components/ui/skeletons';

const GROUPS: Record<SalesGroup, string> = {
  customer: msg('Customer'),
  product: msg('Product'),
  month: msg('Month'),
  day: msg('Day'),
};

/** The report on the screen can still be the one before the last choice, so the names follow its own group. */
function rowName(group: SalesGroup, name: string | null): string {
  if (group === 'month') return formatMonth(name!);
  if (group === 'day') return formatDate(name);
  return name ?? t('Cash customers (POS)');
}

export default function SalesReportPage() {
  const [group, setGroup] = useState<SalesGroup>('customer');
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const [query, setQuery] = useState({ from, to });
  const { data: report, isFetching, isError } = useSalesReport(group, query.from, query.to);
  const { data: company } = useCompany();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQuery({ from, to });
  }

  function showFinancialYear(start: string) {
    setFrom(start); setTo(today()); setQuery({ from: start, to: today() });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('Sales Report')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="sales-report" filters={{ ...query, group }} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3 print:hidden">
        <Field label={t('Show by')}>
          <SelectField value={group} onChange={(e) => setGroup(e.target.value as SalesGroup)} className="w-40">
            {(Object.keys(GROUPS) as SalesGroup[]).map((key) => <option key={key} value={key}>{t(GROUPS[key])}</option>)}
          </SelectField>
        </Field>
        <Field label={t('From')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" required /></Field>
        <Field label={t('To')}><Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" required /></Field>
        <Button type="submit" loading={isFetching}><Icon name="analytics" />{isFetching ? t('Loading…') : t('Run Report')}</Button>
        {company && (
          <Button type="button" variant="outline" onClick={() => showFinancialYear(company.fiscal_year_start)}><Icon name="date_range" />{t('This financial year')}</Button>
        )}
      </form>

      {isError && <p className="text-destructive">{t('The report could not be loaded. Try again.')}</p>}
      {!report && isFetching && <Waiting className="space-y-4"><PeriodSkeleton /><TableSkeleton cols="tnnnnnnnn" foot /></Waiting>}
      {report && (
        <div className="space-y-4">
          <div className="hidden print:block"><PaperHeader company={company} title={t('Sales Report')} /></div>
          <p className="text-sm text-muted-foreground">
            {t('Period: {fromDate} to {toDate}', { fromDate: formatDate(report.from_date), toDate: formatDate(report.to_date) })}
            {' · '}{t('Invoices and cashier sales, before VAT. Returns count on the day the goods came back.')}
          </p>
          <ReportTable report={report} />
        </div>
      )}
    </div>
  );
}

function ReportTable({ report }: { report: SalesReport }) {
  const { group, rows, total } = report;

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t(GROUPS[group])}</TableHead>
            <TableHead className="text-end">{t('Invoices and receipts')}</TableHead>
            <TableHead className="text-end">{t('Quantity')}</TableHead>
            <TableHead className="text-end">{t('Sales')}</TableHead>
            <TableHead className="text-end">{t('Returns')}</TableHead>
            <TableHead className="text-end">{t('Net sales')}</TableHead>
            <TableHead className="text-end">{t('Cost')}</TableHead>
            <TableHead className="text-end">{t('Profit')}</TableHead>
            <TableHead className="text-end">{t('Profit %')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length ? rows.map((row) => (
            <TableRow key={row.id ?? row.name ?? 'cash'}>
              <TableCell className="font-medium"><bdi>{rowName(group, row.name)}</bdi></TableCell>
              <Sums sums={row} />
            </TableRow>
          )) : (
            <TableEmpty colSpan={9}>{t('Nothing was sold in this period.')}</TableEmpty>
          )}
          {rows.length > 0 && <TableRow className="font-bold bg-muted/30"><TableCell>{t('Total')}</TableCell><Sums sums={total} /></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}

function Sums({ sums }: { sums: SalesSums }) {
  return (
    <>
      <TableCell className="text-end">{formatNumber(sums.documents)}</TableCell>
      <TableCell className="text-end">{formatNumber(sums.qty)}</TableCell>
      <TableCell className="text-end">{formatCents(sums.sales)}</TableCell>
      <TableCell className="text-end">{sums.returns ? formatCents(sums.returns) : '—'}</TableCell>
      <TableCell className="text-end">{formatCents(sums.net)}</TableCell>
      <TableCell className="text-end">{formatCents(sums.cost)}</TableCell>
      <TableCell className={`text-end ${sums.profit < 0 ? 'text-destructive' : ''}`}>{formatCents(sums.profit)}</TableCell>
      <TableCell className="text-end">{sums.margin === null ? '—' : `${formatNumber(sums.margin)}%`}</TableCell>
    </>
  );
}
