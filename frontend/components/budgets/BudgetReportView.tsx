'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { BudgetReportQuery, BudgetReportRow, Compared } from '@/lib/api/budgets';
import { useBudgetReport } from '@/lib/hooks/useBudgets';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { formatMonth, today } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { ExportButtons } from '@/components/ExportButtons';
import { Field, SelectField } from '@/components/forms';
import { Button, buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { StatCard } from '@/components/ui/stat-card';
import { FieldSkeleton, PageSkeleton, SectionSkeleton, StatsSkeleton } from '@/components/ui/skeletons';

const tone = (c: Compared) => (c.difference === 0 ? '' : c.is_good ? 'text-success' : 'text-destructive');
const signed = (amount: number) => (amount > 0 ? `+${formatCents(amount)}` : formatCents(amount));
const percent = (c: Compared) => (c.percent === null ? '—' : `${formatNumber(c.percent)}%`);

/** What was planned next to what was posted. */
export function BudgetReportView({ initialId }: { initialId?: number }) {
  const [query, setQuery] = useState<BudgetReportQuery>({ budget_id: initialId });
  const { data, isLoading, isError } = useBudgetReport(query);
  const { hasPermission } = usePermissions();

  if (isLoading) return (
    <PageSkeleton title={t('Budget vs Actual')} actions={['w-10', 'w-24']}>
      <div className="grid max-w-2xl gap-4 sm:grid-cols-3"><FieldSkeleton /><FieldSkeleton /><FieldSkeleton /></div>
      <StatsSkeleton count={3} notes={2} className="sm:grid-cols-3" />
      <SectionSkeleton title={t('Revenue')} cols="tnnnnn" rows={3} foot />
      <SectionSkeleton title={t('Expenses')} cols="tnnnnn" foot />
      <SectionSkeleton title={t('Month by month')} cols="tnnnnnn" rows={12} />
    </PageSkeleton>
  );
  if (isError || !data) return <p className="text-destructive">{t('Budget not found.')}</p>;

  if (!data.budget) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">{t('Budget vs Actual')}</h1>
        <p className="text-muted-foreground">{t('Write a budget first, then compare it here with what really happens.')}</p>
        {hasPermission('create-accounting') && <Link href="/budgets/new" className={buttonVariants()}><Icon name="post_add" />{t('New Budget')}</Link>}
      </div>
    );
  }

  const { budget, budgets, from, to, rows, totals, months } = data;
  const nameOf = (b: typeof budget) => `${b.year} · ${b.branch?.name ?? t('Whole company')}`;
  /** Moving one end past the other moves both. */
  const setPeriod = (start: string, end: string) => setQuery({ budget_id: budget.id, from_month: start, to_month: end });

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-2xl font-bold">{t('Budget vs Actual')}</h1>
        <div className="flex gap-1">
          <ExportButtons name="budget" filters={{ budget_id: String(budget.id), from_month: from, to_month: to }} />
          <Button variant="outline" onClick={() => window.print()}><Icon name="print" />{t('Print')}</Button>
        </div>
      </div>
      <h1 className="hidden print:block text-xl font-bold text-center">{t('Budget vs Actual')} · {nameOf(budget)} · {formatMonth(from)} – {formatMonth(to)}</h1>

      <div className="grid gap-4 sm:grid-cols-3 max-w-2xl print:hidden">
        <Field label={t('Budget')}>
          <SelectField value={budget.id} onChange={(e) => setQuery({ budget_id: Number(e.target.value) })}>
            {budgets.map((b) => <option key={b.id} value={b.id}>{nameOf(b)}</option>)}
          </SelectField>
        </Field>
        <Field label={t('From month')}>
          <SelectField value={from} onChange={(e) => setPeriod(e.target.value, e.target.value > to ? e.target.value : to)}>
            {budget.months.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </SelectField>
        </Field>
        <Field label={t('To month')}>
          <SelectField value={to} onChange={(e) => setPeriod(e.target.value < from ? e.target.value : from, e.target.value)}>
            {budget.months.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </SelectField>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 print:grid-cols-3">
        {([
          [t('Revenue'), totals.revenue, 'trending_up', 'teal'],
          [t('Expenses'), totals.expenses, 'account_balance_wallet', 'orange'],
          [t('Net Profit'), totals.profit, 'balance', totals.profit.actual < 0 ? 'red' : 'indigo'],
        ] as const).map(([label, c, icon, color]) => (
          <StatCard key={label} label={label} value={formatCents(c.actual)} icon={icon} tone={color} note={
            <>
              <p className="text-muted-foreground">{t('Budget: {amount}', { amount: formatCents(c.budget) })}</p>
              <p className={cn('flex gap-4 font-medium', tone(c))}>
                <bdi>{signed(c.difference)}</bdi>
                {c.percent !== null && <bdi>({percent(c)})</bdi>}
              </p>
            </>
          } />
        ))}
      </div>

      {(['income', 'expense'] as const).map((type) => (
        <Accounts key={type} title={type === 'income' ? t('Revenue') : t('Expenses')} rows={rows.filter((r) => r.type === type)}
          total={type === 'income' ? totals.revenue : totals.expenses} linked={hasPermission('view-accounting')} />
      ))}

      <section>
        <h2 className="text-lg font-semibold mb-2">{t('Month by month')}</h2>
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Month')}</TableHead>
                <TableHead className="text-end">{t('Planned revenue')}</TableHead>
                <TableHead className="text-end">{t('Actual revenue')}</TableHead>
                <TableHead className="text-end">{t('Planned expenses')}</TableHead>
                <TableHead className="text-end">{t('Actual expenses')}</TableHead>
                <TableHead className="text-end">{t('Planned profit')}</TableHead>
                <TableHead className="text-end">{t('Actual profit')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {months.map((m) => {
                const future = m.month > today().slice(0, 7);
                return (
                  <TableRow key={m.month} className={m.month >= from && m.month <= to ? '' : 'text-muted-foreground'}>
                    <TableCell>{formatMonth(m.month)}</TableCell>
                    {([m.revenue, m.expenses, m.profit]).flatMap((c, i) => [
                      <TableCell key={`${i}b`} className="text-end">{formatCents(c.budget)}</TableCell>,
                      <TableCell key={`${i}a`} className={cn('text-end font-medium', !future && tone(c))}>{future && !c.actual ? '—' : formatCents(c.actual)}</TableCell>,
                    ])}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}

function Accounts({ title, rows, total, linked }: { title: string; rows: BudgetReportRow[]; total: Compared; linked: boolean }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-2">{title}</h2>
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Account')}</TableHead>
              <TableHead className="text-end">{t('Budget')}</TableHead>
              <TableHead className="text-end">{t('Actual')}</TableHead>
              <TableHead className="text-end">{t('Difference')}</TableHead>
              <TableHead className="text-end">{t('% of budget')}</TableHead>
              <TableHead className="text-end">{t('Budget for the year')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length ? rows.map((r) => (
              <TableRow key={r.account_id}>
                <TableCell>
                  <span className="font-mono text-xs text-muted-foreground">{r.code}</span>{' '}
                  {linked ? <Link className="hover:underline" href={`/accounting/ledger?account_id=${r.account_id}`}>{r.name}</Link> : r.name}
                  {!r.is_planned && <span className="block text-xs text-muted-foreground">{t('Not in the budget')}</span>}
                </TableCell>
                <TableCell className="text-end">{formatCents(r.budget)}</TableCell>
                <TableCell className="text-end font-medium">{formatCents(r.actual)}</TableCell>
                <TableCell className={cn('text-end font-medium', tone(r))}><bdi>{signed(r.difference)}</bdi></TableCell>
                <TableCell className="text-end">{percent(r)}</TableCell>
                <TableCell className="text-end text-muted-foreground">{formatCents(r.year_budget)}</TableCell>
              </TableRow>
            )) : (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-4">{t('Nothing planned or recorded.')}</TableCell></TableRow>
            )}
            <TableRow className="bg-muted/30 font-bold">
              <TableCell>{t('Total')}</TableCell>
              <TableCell className="text-end">{formatCents(total.budget)}</TableCell>
              <TableCell className="text-end">{formatCents(total.actual)}</TableCell>
              <TableCell className={cn('text-end', tone(total))}><bdi>{signed(total.difference)}</bdi></TableCell>
              <TableCell className="text-end">{percent(total)}</TableCell>
              <TableCell className="text-end">{formatCents(rows.reduce((s, r) => s + r.year_budget, 0))}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
