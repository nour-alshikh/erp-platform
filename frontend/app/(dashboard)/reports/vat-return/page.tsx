'use client';

import { useState } from 'react';
import type { VatSection, VatSource } from '@/lib/api/reports';
import { useVatReturn } from '@/lib/hooks/useReports';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents } from '@/lib/utils/money';
import { msg, t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { Field, today } from '@/components/forms';
import { AmountRow, PaperHeader } from '@/components/layout/PaperHeader';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { TotalCard } from '@/components/ui/stat-card';
import { PeriodSkeleton, SectionSkeleton, TotalSkeleton, Waiting } from '@/components/ui/skeletons';

const SOURCES: Record<VatSource, string> = {
  invoice: msg('Invoices'),
  pos_transaction: msg('POS sales'),
  credit_note: msg('Sales returns'),
  pos_return: msg('POS returns'),
  grn: msg('Vendor bills'),
  debit_note: msg('Purchase returns'),
  fixed_asset: msg('Fixed assets bought'),
  asset_disposal: msg('Fixed assets sold'),
};

export default function VatReturnPage() {
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const [query, setQuery] = useState({ from, to });
  const { data: report, isFetching } = useVatReturn(query.from, query.to);
  const { data: company } = useCompany();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQuery({ from, to });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('VAT Return')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="vat-return" filters={query} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3 print:hidden">
        <Field label={t('From')}><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" required /></Field>
        <Field label={t('To')}><Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" required /></Field>
        <Button type="submit" loading={isFetching}><Icon name="analytics" />{isFetching ? t('Loading…') : t('Run Report')}</Button>
      </form>

      {!report && isFetching && (
        <Waiting className="space-y-6">
          <PeriodSkeleton />
          <SectionSkeleton title={t('Sales — VAT collected (2050)')} cols="tnn" rows={3} foot />
          <SectionSkeleton title={t('Purchases — VAT paid (1060)')} cols="tnn" rows={2} foot />
          <TotalSkeleton />
        </Waiting>
      )}
      {report && (
        <div className="space-y-6">
          <div className="hidden print:block"><PaperHeader company={company} title={t('VAT Return · الإقرار الضريبي')} /></div>
          <p className="text-sm text-muted-foreground">{t('Period: {fromDate} to {toDate}', { fromDate: formatDate(report.from_date), toDate: formatDate(report.to_date) })}</p>

          <SectionTable title={t('Sales — VAT collected (2050)')} section={report.sales} />
          <SectionTable title={t('Purchases — VAT paid (1060)')} section={report.purchases} />

          <TotalCard label={report.payable >= 0 ? t('To pay to the tax authority') : t('In your favour')} value={formatCents(Math.abs(report.payable), company?.currency)} />

          {(report.other.vat_payable !== 0 || report.other.vat_receivable !== 0) && (
            <Card title={t('Not counted above')} className="text-sm">
              <p className="text-muted-foreground mb-2">{t('Vouchers and manual entries on the VAT accounts in this period, such as paying the last return. Review them before you file.')}</p>
              <AmountRow label={t('Change in 2050 VAT Payable')} value={formatCents(report.other.vat_payable)} />
              <AmountRow label={t('Change in 1060 VAT Receivable')} value={formatCents(report.other.vat_receivable)} />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function SectionTable({ title, section }: { title: string; section: VatSection }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-2">{title}</h2>
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Source')}</TableHead>
              <TableHead className="text-end">{t('Amount before VAT')}</TableHead>
              <TableHead className="text-end">{t('VAT')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {section.rows.map((row) => (
              <TableRow key={row.source}>
                <TableCell>{t(SOURCES[row.source])}</TableCell>
                <TableCell className="text-end">{formatCents(row.net)}</TableCell>
                <TableCell className="text-end">{formatCents(row.tax)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="font-bold bg-muted/30">
              <TableCell>{t('Total')}</TableCell>
              <TableCell className="text-end">{formatCents(section.net)}</TableCell>
              <TableCell className="text-end">{formatCents(section.tax)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
