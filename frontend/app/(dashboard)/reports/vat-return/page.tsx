'use client';

import { useState } from 'react';
import type { VatSection, VatSource } from '@/lib/api/reports';
import { useVatReturn } from '@/lib/hooks/useReports';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents } from '@/lib/utils/money';
import { Field, today } from '@/components/forms';
import { AmountRow, PaperHeader } from '@/components/layout/PaperHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const SOURCES: Record<VatSource, string> = {
  invoice: 'Invoices',
  pos_transaction: 'POS sales',
  credit_note: 'Sales returns',
  pos_return: 'POS returns',
  grn: 'Vendor bills',
  debit_note: 'Purchase returns',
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
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-2xl font-bold">VAT Return</h1>
        <Button variant="outline" onClick={() => window.print()}>Print</Button>
      </div>

      <form onSubmit={handleSubmit} className="flex items-end gap-3 print:hidden">
        <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" required /></Field>
        <Field label="To"><Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" required /></Field>
        <Button type="submit" disabled={isFetching}>{isFetching ? 'Loading…' : 'Run Report'}</Button>
      </form>

      {report && (
        <div className="space-y-6">
          <div className="hidden print:block"><PaperHeader company={company} title="VAT Return · الإقرار الضريبي" /></div>
          <p className="text-sm text-muted-foreground">Period: {report.from_date} to {report.to_date}</p>

          <SectionTable title="Sales — VAT collected (2050)" section={report.sales} />
          <SectionTable title="Purchases — VAT paid (1060)" section={report.purchases} />

          <div className="border rounded-lg p-4 text-xl font-bold flex justify-between">
            <span>{report.payable >= 0 ? 'To pay to the tax authority' : 'In your favour'}</span>
            <span>{formatCents(Math.abs(report.payable), company?.currency)}</span>
          </div>

          {(report.other.vat_payable !== 0 || report.other.vat_receivable !== 0) && (
            <div className="border rounded-lg p-4 text-sm">
              <h2 className="font-semibold">Not counted above</h2>
              <p className="text-muted-foreground mb-2">Vouchers and manual entries on the VAT accounts in this period, such as paying the last return. Review them before you file.</p>
              <AmountRow label="Change in 2050 VAT Payable" value={formatCents(report.other.vat_payable)} />
              <AmountRow label="Change in 1060 VAT Receivable" value={formatCents(report.other.vat_receivable)} />
            </div>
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
      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Amount before VAT</TableHead>
              <TableHead className="text-right">VAT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {section.rows.map((row) => (
              <TableRow key={row.source}>
                <TableCell>{SOURCES[row.source]}</TableCell>
                <TableCell className="text-right">{formatCents(row.net)}</TableCell>
                <TableCell className="text-right">{formatCents(row.tax)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="font-bold bg-muted/30">
              <TableCell>Total</TableCell>
              <TableCell className="text-right">{formatCents(section.net)}</TableCell>
              <TableCell className="text-right">{formatCents(section.tax)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
