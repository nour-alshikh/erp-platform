'use client';

import { useState } from 'react';
import { useIncomeStatement } from '@/lib/hooks/useReports';
import { useCompany } from '@/lib/hooks/useSettings';
import { formatCents } from '@/lib/utils/money';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/utils/dates';
import { ExportButtons } from '@/components/ExportButtons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/forms';
import { useBranches } from '@/lib/hooks/useBranches';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

function today()      { return new Date().toISOString().slice(0, 10); }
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

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-2xl font-bold">{t('Income Statement')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="income-statement" filters={{ ...query, branch_id: branch }} />
          <Button variant="outline" onClick={() => window.print()}>{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-2xl font-bold text-center">{t('Income Statement')}</h1>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div>
          <label className="text-sm font-medium mb-1 block">{t('From')}</label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        </div>
        <div>
          <label className="text-sm font-medium mb-1 block">{t('To')}</label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        </div>
        {!!branches?.length && (
          <div>
            <label className="text-sm font-medium mb-1 block">{t('Branch')}</label>
            <NativeSelect className="w-44" value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">{t('All branches')}</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              <option value="none">{t('No branch')}</option>
            </NativeSelect>
          </div>
        )}
        <Button onClick={() => setQuery({ from, to })} disabled={isFetching}>
          {isFetching ? t('Loading…') : t('Run Report')}
        </Button>
        {company && (
          <Button variant="outline" onClick={() => showFinancialYear(company.fiscal_year_start)}>{t('This financial year')}</Button>
        )}
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">{t('Loading…')}</p>
      ) : data ? (
        <>
          <p className="text-sm text-muted-foreground print:text-center">
            {t('Period: {fromDate} to {toDate}', { fromDate: formatDate(data.from_date), toDate: formatDate(data.to_date) })}
            {branch && ` · ${branch === 'none' ? t('No branch') : branches?.find((b) => String(b.id) === branch)?.name}`}
          </p>

          {/* Summary cards */}
          <div className="grid grid-cols-3 gap-4 print:gap-2">
            <div className="border rounded-xl p-4 bg-green-50 dark:bg-green-950/20">
              <p className="text-sm text-muted-foreground">{t('Total Revenue')}</p>
              <p className="text-2xl font-bold text-green-700 dark:text-green-400">{formatCents(data.revenue)}</p>
            </div>
            <div className="border rounded-xl p-4 bg-red-50 dark:bg-red-950/20">
              <p className="text-sm text-muted-foreground">{t('Total Expenses')}</p>
              <p className="text-2xl font-bold text-red-700 dark:text-red-400">{formatCents(data.expenses)}</p>
            </div>
            <div className={`border rounded-xl p-4 ${data.net_profit >= 0 ? 'bg-blue-50 dark:bg-blue-950/20' : 'bg-orange-50 dark:bg-orange-950/20'}`}>
              <p className="text-sm text-muted-foreground">{t('Net Profit')}</p>
              <p className={`text-2xl font-bold ${data.net_profit >= 0 ? 'text-blue-700 dark:text-blue-400' : 'text-orange-700 dark:text-orange-400'}`}>
                {data.net_profit < 0 ? '(' : ''}{formatCents(Math.abs(data.net_profit))}{data.net_profit < 0 ? ')' : ''}
              </p>
            </div>
          </div>

          {!!data.branches?.length && <BranchTable rows={data.branches} total={data} onOpen={setBranch} />}

          {/* Revenue section */}
          <section>
            <h2 className="text-lg font-semibold mb-2">{t('Revenue')}</h2>
            <div className="border rounded-lg overflow-hidden">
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
                      <TableCell className="text-end text-green-700 font-medium">{formatCents(r.net)}</TableCell>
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
                    <td className="px-4 py-2 text-end font-bold text-green-700">{formatCents(data.revenue)}</td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </section>

          {/* Expense section */}
          <section>
            <h2 className="text-lg font-semibold mb-2">{t('Expenses')}</h2>
            <div className="border rounded-lg overflow-hidden">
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
                      <TableCell className="text-end text-red-700 font-medium">{formatCents(r.net)}</TableCell>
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
                    <td className="px-4 py-2 text-end font-bold text-red-700">{formatCents(data.expenses)}</td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </section>

          {/* Net profit bar */}
          <div className="border-t pt-4 flex justify-between items-center text-xl font-bold">
            <span>{t('Net Profit / (Loss)')}</span>
            <span className={data.net_profit >= 0 ? 'text-blue-700' : 'text-destructive'}>
              {data.net_profit < 0 ? '(' : ''}{formatCents(Math.abs(data.net_profit))}{data.net_profit < 0 ? ')' : ''}
            </span>
          </div>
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
      <div className="border rounded-lg overflow-hidden">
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
                  <button type="button" className="underline underline-offset-4" onClick={() => onOpen(String(row.id ?? 'none'))}>{row.name}</button>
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
