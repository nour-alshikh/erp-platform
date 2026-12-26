'use client';

import { useState } from 'react';
import { useIncomeStatement } from '@/lib/hooks/useReports';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate, today } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, SelectField } from '@/components/forms';
import { useBranches } from '@/lib/hooks/useBranches';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { StatCard, TotalCard } from '@/components/ui/stat-card';
import { PeriodSkeleton, SectionSkeleton, StatsSkeleton, Waiting } from '@/components/ui/skeletons';

function monthStart() { return today().slice(0, 8) + '01'; }

export default function IncomeStatementPage() {
  const [from, setFrom] = useState(monthStart());
  const [to,   setTo]   = useState(today());
  const [query, setQuery] = useState({ from: monthStart(), to: today() });
  const [branch, setBranch] = useState('');
  const { data: branches } = useBranches();
  const { data: company } = useCompany();

  function showFinancialYear(start: string) {
    setFrom(start); setTo(today()); setQuery({ from: start, to: today() });
  }

  const { data, isLoading, isFetching } = useIncomeStatement(query.from, query.to, branch);

  const incomeRows  = data?.rows?.filter((r: any) => r.type === 'income')  ?? [];
  const expenseRows = data?.rows?.filter((r: any) => r.type === 'expense') ?? [];

  const profit = data && (data.net_profit < 0 ? `(${formatCents(-data.net_profit)})` : formatCents(data.net_profit));

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('Income Statement')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="income-statement" filters={{ ...query, branch_id: branch }} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('Income Statement')}</h1>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <Field name="from" label={t('From')}>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        </Field>
        <Field name="to" label={t('To')}>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        </Field>
        {!!branches?.length && (
          <Field name="branch_id" label={t('Branch')}>
            <SelectField className="w-44" value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">{t('All branches')}</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              <option value="none">{t('No branch')}</option>
            </SelectField>
          </Field>
        )}
        <Button onClick={() => setQuery({ from, to })} loading={isFetching}>
          <Icon name="analytics" />{isFetching ? t('Loading…') : t('Run Report')}
        </Button>
        {company && (
          <Button variant="outline" onClick={() => showFinancialYear(company.fiscal_year_start)}><Icon name="date_range" />{t('This financial year')}</Button>
        )}
      </div>

      {isLoading ? (
        <Waiting className="space-y-6">
          <PeriodSkeleton />
          <StatsSkeleton count={3} className="sm:grid-cols-3" />
          <SectionSkeleton title={t('Revenue')} cols="ctn" rows={3} foot />
          <SectionSkeleton title={t('Expenses')} cols="ctn" foot />
        </Waiting>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground print:text-center">
            {t('Period: {fromDate} to {toDate}', { fromDate: formatDate(data.from_date), toDate: formatDate(data.to_date) })}
            {branch && ` · ${branch === 'none' ? t('No branch') : branches?.find((b) => String(b.id) === branch)?.name}`}
          </p>

          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-3 print:grid-cols-3 print:gap-2">
            <StatCard label={t('Total Revenue')} value={formatCents(data.revenue)} icon="trending_up" tone="teal" />
            <StatCard label={t('Total Expenses')} value={formatCents(data.expenses)} icon="account_balance_wallet" tone="orange" />
            <StatCard label={t('Net Profit')} value={profit} icon="balance" tone={data.net_profit < 0 ? 'red' : 'indigo'} />
          </div>

          {!!data.branches?.length && <BranchTable rows={data.branches} total={data} onOpen={setBranch} />}

          {/* Revenue section */}
          <section>
            <h2 className="text-lg font-semibold mb-2">{t('Revenue')}</h2>
            <div className="rounded-xl border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">{t('Code')}</TableHead>
                    <TableHead>{t('Account')}</TableHead>
                    <TableHead className="text-end">{t('Amount')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {incomeRows.length ? incomeRows.map((r: any, i: number) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono text-sm">{r.code}</TableCell>
                      <TableCell>{r.name}</TableCell>
                      <TableCell className="text-end text-success font-medium">{formatCents(r.net)}</TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground py-4">{t('No revenue accounts.')}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
                <tfoot className="border-t bg-muted/30">
                  <tr>
                    <td colSpan={2} className="px-4 py-2 font-bold text-sm">{t('Total Revenue')}</td>
                    <td className="px-4 py-2 text-end font-bold text-success">{formatCents(data.revenue)}</td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </section>

          {/* Expense section */}
          <section>
            <h2 className="text-lg font-semibold mb-2">{t('Expenses')}</h2>
            <div className="rounded-xl border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">{t('Code')}</TableHead>
                    <TableHead>{t('Account')}</TableHead>
                    <TableHead className="text-end">{t('Amount')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenseRows.length ? expenseRows.map((r: any, i: number) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono text-sm">{r.code}</TableCell>
                      <TableCell>{r.name}</TableCell>
                      <TableCell className="text-end text-destructive font-medium">{formatCents(r.net)}</TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground py-4">{t('No expense accounts.')}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
                <tfoot className="border-t bg-muted/30">
                  <tr>
                    <td colSpan={2} className="px-4 py-2 font-bold text-sm">{t('Total Expenses')}</td>
                    <td className="px-4 py-2 text-end font-bold text-destructive">{formatCents(data.expenses)}</td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </section>

          {/* Net profit bar */}
          <TotalCard label={t('Net Profit / (Loss)')} value={profit} />
        </>
      ) : null}
    </div>
  );
}

interface Totals { revenue: number; expenses: number; net_profit: number }

/** The branches side by side. The last row is the whole company. */
function BranchTable({ rows, total, onOpen }: { rows: (Totals & { id: number | null; name: string })[]; total: Totals; onOpen: (branch: string) => void }) {
  const amounts = (r: Totals) => [r.revenue, r.expenses, r.net_profit].map((amount, i) => (
    <TableCell key={i} className={`text-end ${amount < 0 ? 'text-destructive' : ''}`}>{formatCents(amount)}</TableCell>
  ));

  return (
    <section>
      <h2 className="text-lg font-semibold mb-2">{t('Branches')}</h2>
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Branch')}</TableHead>
              <TableHead className="text-end">{t('Revenue')}</TableHead>
              <TableHead className="text-end">{t('Expenses')}</TableHead>
              <TableHead className="text-end">{t('Net Profit')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id ?? 'none'}>
                <TableCell>
                  <button type="button" className="font-medium text-brand underline-offset-4 hover:underline" onClick={() => onOpen(String(row.id ?? 'none'))}>{row.name}</button>
                </TableCell>
                {amounts(row)}
              </TableRow>
            ))}
            <TableRow className="bg-muted/30 font-bold"><TableCell>{t('Whole company')}</TableCell>{amounts(total)}</TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
