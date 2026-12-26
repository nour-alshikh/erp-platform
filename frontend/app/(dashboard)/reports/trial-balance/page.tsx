'use client';

import { useState } from 'react';
import { useTrialBalance } from '@/lib/hooks/useReports';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents } from '@/lib/utils/money';
import { t, term } from '@/lib/i18n';
import { formatDate, today } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { PeriodSkeleton, TableSkeleton, Waiting } from '@/components/ui/skeletons';

function monthStart() { return today().slice(0, 8) + '01'; }

export default function TrialBalancePage() {
  const [from, setFrom] = useState(monthStart());
  const [to,   setTo]   = useState(today());
  const [query, setQuery] = useState({ from: monthStart(), to: today() });
  const { data: company } = useCompany();

  function showFinancialYear(start: string) {
    setFrom(start); setTo(today()); setQuery({ from: start, to: today() });
  }

  const { data, isLoading, isFetching } = useTrialBalance(query.from, query.to);

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('Trial Balance')}</h1>
        <div className="flex flex-wrap gap-1">
          <ExportButtons name="trial-balance" filters={query} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('Trial Balance')}</h1>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <Field name="from" label={t('From')}>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        </Field>
        <Field name="to" label={t('To')}>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        </Field>
        <Button onClick={() => setQuery({ from, to })} loading={isFetching}>
          <Icon name="analytics" />{isFetching ? t('Loading…') : t('Run Report')}
        </Button>
        {company && (
          <Button variant="outline" onClick={() => showFinancialYear(company.fiscal_year_start)}><Icon name="date_range" />{t('This financial year')}</Button>
        )}
      </div>

      {isLoading ? (
        <Waiting className="space-y-6"><PeriodSkeleton /><TableSkeleton cols="cttnnn" rows={8} foot /></Waiting>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground print:text-center">
            {t('Period: {fromDate} to {toDate}', { fromDate: formatDate(data.from_date), toDate: formatDate(data.to_date) })}
          </p>
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">{t('Code')}</TableHead>
                  <TableHead>{t('Account Name')}</TableHead>
                  <TableHead>{t('Type')}</TableHead>
                  <TableHead className="text-end">{t('Debit')}</TableHead>
                  <TableHead className="text-end">{t('Credit')}</TableHead>
                  <TableHead className="text-end">{t('Balance')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows?.length ? data.rows.map((r: any, i: number) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-sm">{r.code}</TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground capitalize">{term(r.type)}</TableCell>
                    <TableCell className="text-end">{r.total_debit ? formatCents(r.total_debit) : '—'}</TableCell>
                    <TableCell className="text-end">{r.total_credit ? formatCents(r.total_credit) : '—'}</TableCell>
                    <TableCell className={`text-end font-medium ${r.balance < 0 ? 'text-destructive' : ''}`}>
                      {formatCents(Math.abs(r.balance))}{r.balance < 0 ? t(' Cr') : ''}
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableEmpty colSpan={6}>
                      {t('No posted journal entries in this period.')}
                    </TableEmpty>
                )}
              </TableBody>
              {data.rows?.length > 0 && (
                <tfoot className="border-t bg-muted/30">
                  <tr>
                    <td colSpan={3} className="px-4 py-3 font-bold text-sm">{t('Totals')}</td>
                    <td className="px-4 py-3 text-end font-bold">{formatCents(data.total_debit)}</td>
                    <td className="px-4 py-3 text-end font-bold">{formatCents(data.total_credit)}</td>
                    <td className={`px-4 py-3 text-end font-bold ${data.total_debit !== data.total_credit ? 'text-destructive' : 'text-success'}`}>
                      {data.total_debit === data.total_credit ? t('Balanced ✓') : t('Off by {amount}', { amount: formatCents(Math.abs(data.total_debit - data.total_credit)) })}
                    </td>
                  </tr>
                </tfoot>
              )}
            </Table>
          </div>
        </>
      ) : null}
    </div>
  );
}
