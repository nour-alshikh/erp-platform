import type { ReactNode } from 'react';

import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Card, cardStyles } from './card';
import { columnClasses } from './detail-list';
import { Skeleton } from './skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

/**
 * The parts a waiting page is built of. Each takes the room of the real one, so nothing jumps when the data arrives:
 * a page puts together the parts that it will show.
 */

const many = (count: number) => Array.from({ length: count }, (_, i) => i);
const WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-3/5'];

/** Holds what waits, and says so to a screen reader. */
export const Waiting = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div role="status" aria-busy className={className}>
    <span className="sr-only">{t('Loading…')}</span>
    {children}
  </div>
);

/** One line of text. `line` is the height of the real line and the space around it, `className` how long the text is. */
export const TextSkeleton = ({ line = 'h-5', className }: { line?: string; className?: string }) => (
  <div className={cn('flex items-center', line)}><Skeleton className={cn('h-3.5 w-32 max-w-full', className)} /></div>
);

/** `className` is the width of the button. */
export const ButtonSkeleton = ({ className }: { className?: string }) => <Skeleton className={cn('h-10 w-28 rounded-lg', className)} />;

/**
 * A page of one record. A `title` that is known already is shown as it is, and null is for a page without one: then the
 * way back and the buttons stand on one line. `actions` are the widths of its buttons.
 */
export function PageSkeleton({ back = false, title, badge, note, actions = [], className, children }: {
  back?: boolean; title?: string | null; badge?: boolean; note?: ReactNode; actions?: string[]; className?: string; children: ReactNode;
}) {
  const buttons = actions.length > 0 && <div className="flex flex-wrap gap-2">{actions.map((width, i) => <ButtonSkeleton key={i} className={width} />)}</div>;

  return (
    <Waiting className={cn('space-y-6', className)}>
      {back && title !== null && <TextSkeleton line="mb-0 h-6" className="h-3" />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {title === null ? back && <TextSkeleton /> : (
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              {title ? <p className="text-2xl font-bold">{title}</p> : <TextSkeleton line="h-8" className="h-6 w-56" />}
              {badge && <Skeleton className="h-6 w-20" />}
            </div>
            {note}
          </div>
        )}
        {buttons}
      </div>
      {children}
    </Waiting>
  );
}

/** What each letter of `cols` stands for: a short code, a text, a number at the end of its column, a badge, a field, or a button. */
const cells = {
  c: () => <TextSkeleton className="w-10" />,
  t: (i: number) => <TextSkeleton className={cn('h-3.5', WIDTHS[i % WIDTHS.length])} />,
  n: () => <TextSkeleton className="ms-auto w-16" />,
  b: () => <Skeleton className="h-6 w-16" />,
  i: () => <Skeleton className="h-10 w-full rounded-lg" />,
  a: () => <Skeleton className="ms-auto size-5" />,
};

/** A table, one letter for each column: `ttn` is two texts and a number. `foot` adds the line of the totals. */
export function TableSkeleton({ cols, rows = 5, foot }: { cols: string; rows?: number; foot?: boolean }) {
  const letters = cols.split('') as (keyof typeof cells)[];
  const line = (i: number, className?: string) => (
    <TableRow key={i} className={cn('hover:bg-transparent', className)}>
      {letters.map((letter, j) => <TableCell key={j}>{cells[letter](i + j)}</TableCell>)}
    </TableRow>
  );

  return (
    <div className={cn(cardStyles, 'overflow-hidden')}>
      <Table>
        <TableHeader>
          <TableRow>
            {letters.map((letter, i) => <TableHead key={i} className={letter === 'c' ? 'w-24' : undefined}>{letter !== 'a' && <TextSkeleton className={cn(letter === 'c' ? 'w-10' : 'w-16', letter === 'n' && 'ms-auto')} />}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {many(rows).map((i) => line(i))}
          {foot && (
            <TableRow className="bg-muted/30">
              {letters.map((letter, i) => <TableCell key={i}>{i === 0 ? <TextSkeleton className="w-20" /> : letter === 'n' && cells.n()}</TableCell>)}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/** A heading with its table under it. */
export const SectionSkeleton = ({ title, ...table }: { title?: string } & Parameters<typeof TableSkeleton>[0]) => (
  <section>
    <div className="mb-2">{title ? <h2 className="text-lg font-semibold">{title}</h2> : <TextSkeleton line="h-7" className="h-4" />}</div>
    <TableSkeleton {...table} />
  </section>
);

/** The pairs of a `DetailList`. */
export const DetailsSkeleton = ({ count, columns = 3 }: { count: number; columns?: keyof typeof columnClasses }) => (
  <div className={cn('grid grid-cols-2 gap-x-6 gap-y-5', columnClasses[columns])}>
    {many(count).map((i) => (
      <div key={i} className="space-y-0.5"><TextSkeleton className="h-3 w-20" /><TextSkeleton className={WIDTHS[i % WIDTHS.length]} /></div>
    ))}
  </div>
);

/** A row of `StatCard`s. `className` is the grid they stand in. */
export const StatsSkeleton = ({ count, notes = 0, className }: { count: number; notes?: number; className?: string }) => (
  <div className={cn('grid gap-4', className)}>
    {many(count).map((i) => (
      <div key={i} className={cn(cardStyles, 'p-4')}>
        <div className="flex items-start justify-between gap-2"><TextSkeleton line="h-7" className="w-24" /><Skeleton className="size-8 rounded-lg" /></div>
        <TextSkeleton line="mt-1 h-8" className="h-6" />
        {many(notes).map((j) => <TextSkeleton key={j} line="mt-1 h-5" className="h-3 w-28" />)}
      </div>
    ))}
  </div>
);

/** The line of `PageTabs`, over what is in the first one. */
export const TabsSkeleton = ({ count, children }: { count: number; children: ReactNode }) => (
  <div>
    <div className="flex h-12 border-b">
      {many(count).map((i) => <div key={i} className="flex items-center gap-2 px-4 max-sm:flex-1 max-sm:justify-center max-sm:px-3"><Skeleton className="size-5" /><Skeleton className="h-3.5 w-16" /></div>)}
    </div>
    <div className="pt-5">{children}</div>
  </div>
);

/** One labelled control. `className` is its width, or its place in a grid. */
export const FieldSkeleton = ({ hint, tall, className }: { hint?: boolean; tall?: boolean; className?: string }) => (
  <div className={className}>
    <TextSkeleton line="mb-1 h-5" className="w-24" />
    <Skeleton className={cn('w-full rounded-lg', tall ? 'h-16' : 'h-10')} />
    {hint && <TextSkeleton line="mt-1 h-4" className="h-3 w-4/5" />}
  </div>
);

/** The line that a report starts with, which says its period. */
export const PeriodSkeleton = () => <TextSkeleton className="h-3 w-64" />;

export const TotalSkeleton = () => (
  <div className={cn(cardStyles, 'flex items-center justify-between gap-4 bg-accent px-5 py-4')}><TextSkeleton line="h-7" /><TextSkeleton line="h-7" className="h-5 w-28" /></div>
);

/** A voucher, a payslip or another paper: the company and the document at its top, two signatures at its end. */
export const PaperSkeleton = ({ signed, children }: { signed?: boolean; children: ReactNode }) => (
  <Card className="space-y-6 p-6">
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 flex-1"><TextSkeleton line="h-7" className="h-5 w-40" /><TextSkeleton className="h-3 w-52" /></div>
      <div className="flex flex-col items-end"><TextSkeleton line="h-7" className="h-5 w-28" /><TextSkeleton line="h-6" className="w-24" /><TextSkeleton className="h-3 w-20" /></div>
    </div>
    {children}
    {signed && <div className="grid grid-cols-2 gap-12 pt-12">{many(2).map((i) => <div key={i} className="border-t pt-2"><TextSkeleton className="mx-auto w-20" /></div>)}</div>}
  </Card>
);

/** Labels with their amounts at the other end. */
export const AmountsSkeleton = ({ rows, title }: { rows: number; title?: boolean }) => (
  <div>
    {title && <div className="mb-1 border-b pb-1"><TextSkeleton className="w-24" /></div>}
    {many(rows).map((i) => <div key={i} className="flex justify-between gap-4 py-1"><TextSkeleton className={i % 2 ? 'w-24' : 'w-36'} /><TextSkeleton className="w-16" /></div>)}
  </div>
);

const MONTHS = ['h-2/5', 'h-3/5', 'h-1/2', 'h-3/4', 'h-3/5', 'h-4/5', 'h-1/2', 'h-2/3', 'h-2/5', 'h-3/4', 'h-11/12', 'h-2/3'];

/** The columns of a chart over its months. `className` is its height. */
export const ChartSkeleton = ({ className }: { className?: string }) => (
  <div dir="ltr" className={cn('flex h-65 gap-3', className)}>
    <div className="flex flex-col justify-between pb-6">{many(5).map((i) => <Skeleton key={i} className="h-2.5 w-9" />)}</div>
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-1 items-end justify-around gap-1 border-b">{MONTHS.map((height, i) => <Skeleton key={i} className={cn('w-full max-w-7 rounded-b-none', height)} />)}</div>
      <div className="flex h-6 items-end justify-around">{many(6).map((i) => <Skeleton key={i} className="h-2.5 w-8" />)}</div>
    </div>
  </div>
);

/** The same lying down: a name and its bar on each line. */
export const BarsSkeleton = ({ className }: { className?: string }) => (
  <div dir="ltr" className={cn('flex h-45 flex-col justify-around pb-6', className)}>
    {['w-full', 'w-4/5', 'w-3/5', 'w-1/2', 'w-1/3'].map((width) => <div key={width} className="flex items-center gap-3"><Skeleton className="h-2.5 w-24 shrink-0" /><div className="flex-1"><Skeleton className={cn('h-5 rounded-s-none', width)} /></div></div>)}
  </div>
);

/** The biggest ones, each with its share under it. `numbered` puts its place before it. */
export const RankSkeleton = ({ numbered }: { numbered?: boolean }) => (
  <div className="space-y-4">
    {['w-full', 'w-4/5', 'w-3/5', 'w-1/2', 'w-1/3'].map((width, i) => (
      <div key={width} className="flex items-center gap-3">
        {numbered && <Skeleton className="h-3.5 w-3 shrink-0" />}
        <div className="flex-1">
          <div className="flex justify-between gap-4"><TextSkeleton className={i % 2 ? 'w-24' : 'w-36'} /><TextSkeleton className="w-16" /></div>
          <Skeleton className={cn('mt-1.5 h-1.5 rounded-full', width)} />
        </div>
      </div>
    ))}
  </div>
);

/** Short records: a name over a small line, and an amount. `badge` is for those with their status under the amount. */
export const RowsSkeleton = ({ rows = 5, badge, className = 'py-2.5' }: { rows?: number; badge?: boolean; className?: string }) => (
  <div className="divide-y">
    {many(rows).map((i) => (
      <div key={i} className={cn('flex items-center justify-between gap-4', className)}>
        <div className="flex-1"><TextSkeleton className={i % 2 ? 'w-28' : 'w-40'} /><TextSkeleton line="h-4" className="h-3 w-24" /></div>
        <div className="flex flex-col items-end"><TextSkeleton className="w-16" />{badge && <Skeleton className="mt-1 h-6 w-16" />}</div>
      </div>
    ))}
  </div>
);
