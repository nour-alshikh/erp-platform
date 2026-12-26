'use client';

import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Overview, OverviewModule } from '@/lib/api/overview';
import { useOverview } from '@/lib/hooks/useOverview';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { t } from '@/lib/i18n';
import { groupOf, useNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { formatDay, formatMonth } from '@/lib/utils/dates';
import { formatCents, formatNumber } from '@/lib/utils/money';
import { apiError } from '@/components/forms';
import { ModuleTile } from '@/components/layout/ModuleTile';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { chartMoney, chartTooltip } from '@/components/ui/chart';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { moduleViews, type FigureView, type ListView, type ModuleView } from './modules';
import { Panel } from './Panel';
import { ChartSkeleton, RankSkeleton, RowsSkeleton, TextSkeleton } from '@/components/ui/skeletons';

/** The first page of a module: its figures, what waits for someone, the last months, and two short lists. */
export function ModuleOverview({ module }: { module: OverviewModule }) {
  const { data, error } = useOverview(module);
  const { hasPermission } = usePermissions();
  const group = groupOf(useNav(), `/${module}`);
  const view = moduleViews[module]();

  if (!group) return <Notice tone="warning">{t('You do not have permission to open this page.')}</Notice>;

  const figures = view.figures.filter((figure) => !data || figure.name in data.figures);
  const actions = view.actions.filter((action) => hasPermission(action.permission));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <ModuleTile icon={group.icon} filled className="size-10 rounded-lg [&>svg]:size-6" />{t(group.label)}
        </h1>
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Link key={action.href} href={action.href} className={buttonVariants({ variant: 'outline' })}><Icon name={action.icon} />{t(action.label)}</Link>
          ))}
        </div>
      </div>

      {error ? <Notice tone="destructive">{apiError(error)}</Notice> : (
        <>
          <div className={cn('grid grid-cols-2 gap-3 sm:gap-4', figures.length === 3 ? 'lg:grid-cols-3' : 'xl:grid-cols-4')}>
            {figures.map((figure) => <Figure key={figure.name} view={figure} figures={data?.figures} />)}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2"><Trend view={view.trend} rows={data?.trend} /></div>
            <Tasks view={view.tasks} tasks={data?.tasks} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {view.lists.map((list) => <ShortList key={list.name} view={list} rows={data?.lists[list.name]} />)}
          </div>
        </>
      )}
    </div>
  );
}

function Figure({ view, figures }: { view: FigureView; figures?: Overview['figures'] }) {
  const { hasPermission } = usePermissions();
  const value = figures?.[view.name];
  const before = view.compared && figures?.[`${view.name}_before`];
  const show = (amount: unknown) => typeof amount !== 'number' ? '—'
    : view.as === 'percent' ? `${formatNumber(amount)}%` : view.as === 'count' ? formatNumber(amount) : formatCents(amount);
  const bad = typeof value === 'number' && (view.bad === 'late' ? value > 0 : view.bad === 'loss' && value < 0);
  // As long as the sentence it stands for, which takes two lines in a narrow card.
  const waiting = !figures && (view.note || view.compared) && <div><TextSkeleton className="h-3 w-4/5" />{view.compared && <TextSkeleton line="h-5 @[17rem]:hidden" className="h-3 w-1/2" />}</div>;
  const note = figures && view.note ? view.note(figures) : typeof before === 'number' ? t('Same days last month: {amount}', { amount: show(before) }) : null;

  return (
    <StatCard label={t(view.label)} value={show(value)} icon={view.icon} tone={bad ? 'red' : 'module'} loading={!figures}
      note={waiting || note && <span className="text-muted-foreground">{note}</span>}
      href={!view.permission || hasPermission(view.permission) ? view.href : undefined} />
  );
}

function Tasks({ view, tasks }: { view: ModuleView['tasks']; tasks?: Overview['tasks'] }) {
  const { hasPermission } = usePermissions();
  const waiting = Object.entries(view).filter(([name]) => tasks?.[name]);

  return (
    <Card title={t('Waiting for You')} className="p-2">
      {!tasks ? (
        <div>{['w-3/5', 'w-4/5', 'w-1/2'].map((width) => <div key={width} className="flex items-center gap-3 px-3 py-2.5"><Skeleton className="size-7 rounded-lg" /><div className="flex-1"><Skeleton className={cn('h-3.5', width)} /></div><Skeleton className="h-6 w-8" /></div>)}</div>
      ) : waiting.length ? (
        <ul>
          {waiting.map(([name, task]) => {
            const content = (
              <>
                <ModuleTile icon={task.icon} />
                <span className="min-w-0 flex-1">{t(task.label)}</span>
                <Badge className="tabular-nums">{formatNumber(tasks[name])}</Badge>
              </>
            );
            const row = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm';
            return (
              <li key={name}>
                {task.href && (!task.permission || hasPermission(task.permission))
                  ? <Link href={task.href} className={cn(row, 'state-layer outline-none transition-[--state] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50')}>{content}<Icon name="chevron_right" className="size-4 text-muted-foreground" /></Link>
                  : <div className={row}>{content}</div>}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 px-3 py-12 text-center text-sm font-medium text-success">
          <Icon name="task_alt" className="size-8" />{t('Nothing is waiting.')}
        </div>
      )}
    </Card>
  );
}

function Trend({ view, rows }: { view: ModuleView['trend']; rows?: Overview['trend'] }) {
  const show = (value: unknown) => (view.as === 'count' ? formatNumber(Number(value ?? 0)) : formatCents(Number(value ?? 0)));
  const label = (date: string) => (date.length === 7 ? formatMonth(date) : formatDay(date));
  const tick = { fontSize: 11, fill: 'var(--muted-foreground)' };
  const stacked = view.as === 'count';

  return (
    <Card title={t(view.title)}>
      {!rows ? <ChartSkeleton /> : rows.every((row) => view.series.every(({ key }) => !row[key])) ? (
        <p className="py-24 text-center text-sm text-muted-foreground">{t('Nothing recorded in this period yet.')}</p>
      ) : (
        <>
          <div dir="ltr" aria-hidden>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={rows.map((row) => ({ ...row, date: label(row.date) }))} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis stroke="var(--border)" dataKey="date" tick={tick} tickLine={false} />
                <YAxis stroke="var(--border)" tickFormatter={stacked ? formatNumber : chartMoney} allowDecimals={!stacked} tick={tick} tickLine={false} axisLine={false} width={stacked ? 36 : 56} />
                <Tooltip {...chartTooltip} formatter={(value, name) => [show(value), name]} />
                {view.series.length > 1 && <Legend itemSorter={null} iconType="square" iconSize={10} formatter={(name) => <span className="text-sm text-foreground">{name}</span>} />}
                {view.series.map(({ key, label: name, color }) => (
                  <Bar key={key} dataKey={key} name={t(name)} fill={color} stackId={stacked ? 'all' : undefined} maxBarSize={28}
                    radius={stacked ? 0 : [4, 4, 0, 0]} stroke={stacked ? 'var(--card)' : undefined} strokeWidth={stacked ? 1 : 0} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          {/* The same numbers for a screen reader. */}
          <table className="sr-only">
            <thead><tr><th>{t('Date')}</th>{view.series.map(({ key, label: name }) => <th key={key}>{t(name)}</th>)}</tr></thead>
            <tbody>{rows.map((row) => <tr key={row.date}><th>{label(row.date)}</th>{view.series.map(({ key }) => <td key={key}>{show(row[key])}</td>)}</tr>)}</tbody>
          </table>
        </>
      )}
    </Card>
  );
}

function ShortList({ view, rows }: { view: ListView; rows?: Overview['lists'][string] }) {
  const { hasPermission } = usePermissions();
  const most = Math.max(...(rows ?? []).map((row) => row.value ?? 0), 1);

  return (
    <Panel title={t(view.title)} href={view.href} permission={view.permission}>
      {!rows ? (view.share ? <RankSkeleton /> : <div className="-my-2"><RowsSkeleton /></div>) : rows.length ? (
        <ul className={view.share ? 'space-y-4' : '-my-2 divide-y'}>
          {rows.map((row, i) => {
            const { title, note, value, href, late } = view.row(row);
            return (
              <li key={i} className={cn('text-sm', !view.share && 'py-2.5')}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    {href && (!view.open || hasPermission(view.open))
                      ? <Link href={href} className="block truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"><bdi>{title}</bdi></Link>
                      : <p className="truncate font-medium"><bdi>{title}</bdi></p>}
                    {note && <p className="text-xs break-words text-muted-foreground">{note}</p>}
                  </div>
                  <p className={cn('shrink-0 font-semibold tabular-nums', late && 'text-destructive')}>{value}</p>
                </div>
                {view.share && (
                  <div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-muted">
                    <div className="h-1.5 rounded-full bg-module" style={{ width: `${Math.round(((row.value ?? 0) / most) * 100)}%` }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="py-10 text-center text-sm text-muted-foreground">{t(view.empty)}</p>}
    </Panel>
  );
}
