'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import { confirm } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { Budget, BudgetLine } from '@/lib/api/budgets';
import { useLastYear, useSaveBudget } from '@/lib/hooks/useBudgets';
import type { Account } from '@/lib/types/accounting';
import { t } from '@/lib/i18n';
import { formatMonth } from '@/lib/utils/dates';
import { formatCents, toCents } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { BranchField } from '@/components/BranchField';
import { Field, SelectField, apiError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Card, cardStyles } from '@/components/ui/card';
import { ButtonSkeleton, FieldSkeleton, SectionSkeleton, TextSkeleton } from '@/components/ui/skeletons';

/** As typed. The year follows the months, and the months follow the year when it is typed. */
interface Row { year: string; months: string[] }

const EMPTY: Row = { year: '', months: Array(12).fill('') };
const cents = (value: string) => toCents(value || 0) || 0;
const typed = (amount: number) => (amount ? String(amount / 100) : '');
const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

/** Equal months, and the last one takes what is left of the division. */
function spread(year: string): Row {
  const total = cents(year);
  const each = Math.trunc(total / 12);
  return { year, months: Array.from({ length: 12 }, (_, i) => typed(i < 11 ? each : total - each * 11)) };
}

const toRow = (amounts: number[]): Row => ({ year: typed(sum(amounts)), months: amounts.map(typed) });
const toRows = (lines: BudgetLine[]) => Object.fromEntries(lines.map((l) => [l.account_id, toRow(l.amounts)]));

/** "2026-07-01" → the twelve months as 2026-07 … 2027-06 */
function monthsFrom(start: string): string[] {
  const [year, month] = start.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const index = month - 1 + i;
    return `${year + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

const yearName = (start: string) => Array.from(new Set([start.slice(0, 4), monthsFrom(start)[11].slice(0, 4)])).join('/');

/** Writes a new budget, or changes the amounts of one. */
/** The form until its accounts arrive. `fresh` is a new budget, which starts with its year and branch. */
export const BudgetFormSkeleton = ({ fresh }: { fresh?: boolean }) => (
  <div className="space-y-6">
    {fresh && <div className="grid max-w-2xl gap-4 sm:grid-cols-2"><FieldSkeleton /><FieldSkeleton hint /></div>}
    <Card className="flex flex-wrap items-end gap-3"><FieldSkeleton hint className="max-w-sm grow basis-60" /><ButtonSkeleton className="w-36 sm:mb-5" /></Card>
    <div><TextSkeleton className="w-full max-w-3xl" /><TextSkeleton className="w-2/3 max-w-xl" /></div>
    <SectionSkeleton title={t('Revenue')} cols="tia" rows={3} />
    <SectionSkeleton title={t('Expenses')} cols="tia" />
  </div>
);

export function BudgetForm({ budget, accounts, thisYear }: {
  budget?: Budget;
  accounts: Account[];
  /** First day of the financial year we are in. */
  thisYear: string;
}) {
  const router = useRouter();
  const save = useSaveBudget();
  const lastYear = useLastYear();
  const [yearStart, setYearStart] = useState(budget?.year_start ?? thisYear);
  const [branchId, setBranchId] = useState('');
  const [rows, setRows] = useState<Record<number, Row>>(() => toRows(budget?.lines ?? []));
  const [open, setOpen] = useState<number | null>(null);
  const [change, setChange] = useState('');

  const years = [-1, 0, 1].map((n) => `${Number(thisYear.slice(0, 4)) + n}${thisYear.slice(4)}`);
  const months = monthsFrom(yearStart);
  const headings = new Set(accounts.map((a) => a.parent_id));
  const shown = accounts
    .filter((a) => (a.type === 'income' || a.type === 'expense') && ((a.is_active && !headings.has(a.id)) || rows[a.id]))
    .sort((a, b) => a.code.localeCompare(b.code));
  const totalOf = (type: string) => sum(shown.filter((a) => a.type === type).map((a) => sum((rows[a.id] ?? EMPTY).months.map(cents))));
  const [revenue, expenses] = [totalOf('income'), totalOf('expense')];

  const setRow = (id: number, row: Row) => setRows((all) => ({ ...all, [id]: row }));

  function setMonth(id: number, index: number, value: string) {
    const next = (rows[id] ?? EMPTY).months.map((m, i) => (i === index ? value : m));
    setRow(id, { year: typed(sum(next.map(cents))), months: next });
  }

  async function fillFromLastYear() {
    if (Object.values(rows).some((r) => r.months.some(cents)) && !(await confirm({ title: t('Replace the amounts you wrote?'), action: t('Replace'), icon: 'auto_fix_high', danger: true }))) return;
    lastYear.mutate({ year_start: yearStart, branch_id: (budget?.branch?.id ?? Number(branchId)) || undefined }, {
      onSuccess: (lines) => {
        if (!lines.length) { toast.error(t('Nothing was recorded in the year before.')); return; }
        const factor = 1 + Number(change || 0) / 100;
        setRows(toRows(lines.map((l) => ({ ...l, amounts: l.amounts.map((a) => Math.round(a * factor)) }))));
        toast.success(t('Filled. Review the amounts, then save.'));
      },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const lines = shown.map((a) => ({ account_id: a.id, amounts: (rows[a.id] ?? EMPTY).months.map(cents) })).filter((l) => l.amounts.some(Boolean));
    if (!lines.length) { toast.error(t('Enter an amount for at least one account')); return; }
    save.mutate({ id: budget?.id ?? null, data: { year_start: yearStart, branch_id: branchId ? Number(branchId) : undefined, lines } }, {
      onSuccess: () => { toast.success(t('Budget saved')); router.push('/budgets'); },
      onError: (err) => toast.error(apiError(err)),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {!budget && (
        <div className="grid gap-4 sm:grid-cols-2 max-w-2xl">
          <Field name="year_start" label={t('Financial year')} required>
            <SelectField value={yearStart} onChange={(e) => setYearStart(e.target.value)}>
              {years.map((y) => <option key={y} value={y}>{yearName(y)}</option>)}
            </SelectField>
          </Field>
          <BranchField value={branchId} onChange={setBranchId} hint={t('A branch is compared with its own income and expenses only')} />
        </div>
      )}

      <Card className="flex flex-wrap items-end gap-3">
        <Field label={t('Start from what happened last year')} hint={t('Add a percentage, such as 10, or -5 to lower it')} className="grow max-w-sm">
          <Input type="number" min="-100" max="1000" step="0.1" value={change} placeholder="0%" onChange={(e) => setChange(e.target.value)} />
        </Field>
        <Button type="button" variant="outline" className="sm:mb-5" pending={lastYear.isPending} onClick={fillFromLastYear}>
          <Icon name="auto_fix_high" />{lastYear.isPending ? t('Loading…') : t('Fill the amounts')}
        </Button>
      </Card>

      <p className="text-sm text-muted-foreground max-w-3xl">
        {t('Write the amount of the whole year and it is divided equally over the months. Open an account to write each month. Use a minus sign for what lowers income, such as sales returns.')}
      </p>

      {(['income', 'expense'] as const).map((type) => (
        <section key={type}>
          <h2 className="text-lg font-semibold mb-2">{type === 'income' ? t('Revenue') : t('Expenses')}</h2>
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Account')}</TableHead>
                  <TableHead className="w-44">{t('Whole year')}</TableHead>
                  <TableHead className="w-28" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.filter((a) => a.type === type).map((a) => {
                  const row = rows[a.id] ?? EMPTY;
                  return (
                    <Fragment key={a.id}>
                      <TableRow>
                        <TableCell className="whitespace-normal"><span className="font-mono text-xs text-muted-foreground">{a.code}</span> {a.name}</TableCell>
                        <TableCell>
                          <Input type="number" money step="0.01" value={row.year} placeholder="0.00" aria-label={t('{name}, whole year', { name: a.name })}
                            onChange={(e) => setRow(a.id, spread(e.target.value))} />
                        </TableCell>
                        <TableCell>
                          <IconButton icon="expand_more" label={t('Months')} aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)} />
                        </TableCell>
                      </TableRow>
                      {open === a.id && (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={3}>
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                              {months.map((month, i) => (
                                <Field key={month} label={formatMonth(month)}>
                                  <Input type="number" money step="0.01" value={row.months[i]} placeholder="0.00" aria-label={`${a.name}, ${formatMonth(month)}`}
                                    onChange={(e) => setMonth(a.id, i, e.target.value)} />
                                </Field>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>
      ))}

      <div className={cn(cardStyles, 'flex flex-wrap items-center justify-between gap-4 p-4 shadow-md sm:sticky sm:bottom-0')}>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {([[t('Revenue'), revenue], [t('Expenses'), expenses], [t('Expected profit'), revenue - expenses]] as const).map(([label, value]) => (
            <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className={cn('text-lg font-semibold', value < 0 && 'text-destructive')}>{formatCents(value)}</dd></div>
          ))}
        </dl>
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}><Icon name="save" />{save.isPending ? t('Saving…') : t('Save budget')}</Button>
          <Button type="button" variant="ghost" onClick={() => router.push('/budgets')}><Icon name="close" />{t('Cancel')}</Button>
        </div>
      </div>
    </form>
  );
}
