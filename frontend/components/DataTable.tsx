'use client';

import { Fragment, useState, type ReactNode } from 'react';

import type { Page } from '@/lib/api/list';
import { filterFacts, type ListState } from '@/lib/hooks/useList';
import { useIsPhone, useListView, usePageSize, usePreference } from '@/lib/hooks/usePreference';
import { intlLocale, t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { found } from '@/lib/utils/search';
import { ListFilters, ListPager, nextSort } from '@/components/lists';
import { ActionMenu, isAction, type Actions } from '@/components/ui/action-menu';
import { cardStyles } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { TextSkeleton, Waiting } from '@/components/ui/skeletons';
import { SwipeCard } from '@/components/ui/swipe-card';
import { Empty, Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export interface Column<T> {
  /** The header, and the name of the value on a card. */
  label: string;
  /** Without a value the table shows a dash, and a card leaves it out. */
  cell: (row: T) => ReactNode;
  /** The name the API sorts this column by, one of `SORTS` in its repository. */
  sort?: string;
  /** In a `LocalTable`: what this column is sorted by and, when it is a text, searched in. */
  value?: (row: T) => string | number | null | undefined;
  /** Numbers and amounts stand at the end. */
  end?: boolean;
  /** Its place on a card. The first column is the title. The others are listed by name, two on a line. */
  card?: 'title' | 'subtitle' | 'badge' | 'wide' | 'hidden';
  className?: string;
}

interface Shared<T> {
  columns: Column<T>[];
  /**
   * What the "…" button of a row offers, the most useful first. On a phone, swiping a card to the right does the first one,
   * and to the left the one that deletes or cancels, or else the second.
   */
  actions?: (row: T) => Actions;
  /** Why there are no records, when nothing is filtered. */
  empty: string;
  /** What opens under a row. Null for a row that has nothing more. */
  details?: (row: T) => ReactNode;
  rowClassName?: (row: T) => string | undefined;
  /** What the search looks in. */
  placeholder?: string;
  exportName?: string;
  exportFilters?: Record<string, string>;
  /** `FilterSelect`s and the like. */
  filters?: ReactNode;
  dates?: boolean;
  /** Only the table: no row above it. For a short list inside a page. */
  plain?: boolean;
  /** False keeps it a table, for a narrow list beside something else. */
  cards?: boolean;
  search?: boolean;
}

interface Props<T> extends Shared<T> {
  list: ListState;
  query: { data?: Page<T>; isLoading: boolean; isError: boolean; isPlaceholderData?: boolean };
}

/** A list that the API pages: its search, filters, order, pages and actions, as a table or as cards. */
export function DataTable<T extends { id: number | string }>({
  list, query, columns, actions, empty, details, rowClassName, placeholder, exportName, exportFilters, filters, dates, plain, cards = true, search,
}: Props<T>) {
  const [view] = useListView();
  const [openId, setOpenId] = useState<T['id'] | null>(null);
  const asCards = cards && view === 'cards';
  const rows = query.data?.data ?? [];
  const sort = list.filters.sort;
  const sorts = columns.filter((column) => column.sort).map((column) => ({ value: column.sort!, label: column.label }));
  const nothing = list.filtered ? t('Nothing matches the filters.') : empty;
  const parts = { columns, rows, actions, details, rowClassName, openId, toggle: (id: T['id']) => setOpenId(openId === id ? null : id) };
  const waiting = query.isPlaceholderData;

  return (
    <div className="space-y-4">
      {!plain && (
        <ListFilters list={list} placeholder={placeholder} dates={dates} exportName={exportName} exportFilters={exportFilters} sorts={sorts} views={cards} search={search}>
          {filters}
        </ListFilters>
      )}
      <div aria-busy={waiting || query.isLoading} className={cn('transition-opacity duration-200', waiting && 'pointer-events-none opacity-50')}>
        {query.isError && !query.data ? null
          : asCards
            ? query.isLoading ? <CardsSkeleton columns={columns} extra={!!(actions || details)} /> : rows.length ? <CardRows {...parts} /> : <div className={cardStyles}><Empty>{nothing}</Empty></div>
            : (
              <div className={cn(cardStyles, 'overflow-hidden')}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {columns.map((column) => (
                        <SortableHead key={column.label} column={column} current={sort} onSort={(name) => list.set({ sort: nextSort(sort, name) })} />
                      ))}
                      {(actions || details) && <TableHead className="w-px"><span className="sr-only">{t('Actions')}</span></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {query.isLoading ? <SkeletonRows columns={columns} extra={!!(actions || details)} />
                      : rows.length ? <Rows {...parts} />
                        : <TableEmpty colSpan={columns.length + 1}>{nothing}</TableEmpty>}
                  </TableBody>
                </Table>
              </div>
            )}
      </div>
      {(!plain || query.isError || (query.data?.meta.last_page ?? 1) > 1) && <ListPager list={list} query={query} />}
    </div>
  );
}

const compare = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? a - b
  : String(a).localeCompare(String(b), intlLocale(), { numeric: true, sensitivity: 'base' }));

/** The same for a short list that arrives whole: searched, sorted and paged here, by the `value` of its columns. */
export function LocalTable<T extends { id: number | string }>({ rows, failed = false, loading = !failed && !rows, columns, searchIn, paged = true, ...props }: Shared<T> & {
  /** Until they arrive, the table waits. */
  rows?: T[];
  loading?: boolean;
  failed?: boolean;
  /** More texts to search in, besides the columns. */
  searchIn?: (row: T) => (string | null | undefined)[];
  /** False shows them all at once. */
  paged?: boolean;
}) {
  const [{ search, sort, page }, setState] = useState({ search: '', sort: '', page: 1 });
  const [chosenSize, setSize] = usePageSize();
  const size = paged ? chosenSize : Math.max(rows?.length ?? 0, 1);

  const texts = (row: T) => [...columns.map((column) => column.value?.(row)), ...(searchIn?.(row) ?? [])].filter((value) => typeof value === 'string');
  let shown = (rows ?? []).filter((row) => !search || texts(row).some((text) => found(search, text)));
  const value = columns.find((column) => column.label === sort.replace(/^-/, ''))?.value;
  if (value) {
    const direction = sort.startsWith('-') ? -1 : 1;
    shown = shown.sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      // Rows without a value come last, both ways.
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return direction * compare(x, y);
    });
  }

  const last = Math.max(Math.ceil(shown.length / size), 1);
  const current = Math.min(page, last);
  const filters = { search, sort, per_page: String(size) };
  const set = (changes: Record<string, string>) => setState((state) => ({ ...state, page: 1, ...changes }));
  const list: ListState = {
    filters, ...filterFacts(filters), set,
    setPage: (next) => setState((state) => ({ ...state, page: next })),
    setPageSize: (next) => { setSize(next); set({}); },
    clear: () => set({ search: '' }),
  };

  return (
    <DataTable
      {...props} list={list} columns={columns.map((column) => (column.value ? { ...column, sort: column.label } : column))}
      query={{
        isLoading: loading, isError: failed,
        data: rows && { data: shown.slice((current - 1) * size, current * size), meta: { current_page: current, last_page: last, per_page: size, total: shown.length } },
      }}
    />
  );
}

function SortableHead<T>({ column, current, onSort }: { column: Column<T>; current?: string; onSort: (name: string) => void }) {
  const { sort, label, end } = column;
  if (!sort) return <TableHead className={cn(end && 'text-end')}>{label}</TableHead>;

  const direction = current === sort ? 'ascending' : current === `-${sort}` ? 'descending' : undefined;
  return (
    <TableHead aria-sort={direction ?? 'none'} className={cn(end && 'text-end')}>
      <button type="button" onClick={() => onSort(sort)}
        className={cn('group/sort state-layer -mx-2 inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
          direction && 'text-accent-foreground')}>
        {label}
        <span className={cn('transition-opacity duration-150 print:hidden [&>svg]:size-4', !direction && 'opacity-40 group-hover/sort:opacity-100')}>
          <Icon name={direction === 'ascending' ? 'arrow_upward' : direction === 'descending' ? 'arrow_downward' : 'unfold_more'} />
        </span>
      </button>
    </TableHead>
  );
}

interface RowsProps<T extends { id: number | string }> extends Pick<Shared<T>, 'columns' | 'actions' | 'details' | 'rowClassName'> {
  rows: T[];
  openId: T['id'] | null;
  toggle: (id: T['id']) => void;
}

/** One or two actions stand in the row as they are; from three on they go into a "…" menu. */
const RowMenu = ({ actions }: { actions: Actions }) => {
  const all = actions.filter(isAction);
  if (!all.length) return null;
  if (all.length <= 2) {
    return [...all].sort((a, b) => Number(!!a.danger) - Number(!!b.danger)).map(({ icon, label, href, onSelect, danger, loading, pending }) => (
      <IconButton key={label} icon={icon} label={label} href={href} variant={danger ? 'danger' : 'ghost'} loading={loading} pending={pending} onClick={onSelect} />
    ));
  }
  return (
    <ActionMenu actions={all} label={t('Actions')} variant="ghost" size="icon-sm" loading={all.some((action) => action.loading)} pending={all.some((action) => action.pending)}>
      <Icon name="more_horiz" />
    </ActionMenu>
  );
};

const DetailsButton = ({ open, onClick }: { open: boolean; onClick: () => void }) => (
  <IconButton icon="expand_more" label={open ? t('Hide') : t('Details')} aria-expanded={open} onClick={onClick} />
);

const isEmpty = (value: ReactNode) => value == null || value === false || value === '' || value === '—';

function Rows<T extends { id: number | string }>({ rows, columns, actions, details, rowClassName, openId, toggle }: RowsProps<T>) {
  return rows.map((row) => {
    const more = details?.(row);
    const open = openId === row.id;
    return (
      <Fragment key={row.id}>
        <TableRow className={rowClassName?.(row)}>
          {columns.map((column) => {
            const value = column.cell(row);
            return <TableCell key={column.label} className={cn(column.end && 'text-end tabular-nums', column.className)}>{isEmpty(value) ? '—' : value}</TableCell>;
          })}
          {(actions || details) && (
            <TableCell className="py-1 text-end print:hidden">
              {more && <DetailsButton open={open} onClick={() => toggle(row.id)} />}
              {actions && <RowMenu actions={actions(row)} />}
            </TableCell>
          )}
        </TableRow>
        {more && open && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columns.length + 1} className="bg-muted/40 whitespace-normal">{more}</TableCell>
          </TableRow>
        )}
      </Fragment>
    );
  });
}

const grid = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3';

/** Where each column stands on a card. */
function placesOf<T>(columns: Column<T>[]) {
  const title = columns.find((column) => column.card === 'title') ?? columns[0];
  const place = (name: Column<T>['card']) => columns.filter((column) => column !== title && column.card === name);
  return { title, subtitles: place('subtitle'), badges: place('badge'), listed: columns.filter((column) => column !== title && (!column.card || column.card === 'wide')) };
}

function CardRows<T extends { id: number | string }>({ rows, columns, actions, details, rowClassName, openId, toggle }: RowsProps<T>) {
  const phone = useIsPhone();
  const [hint, setHint] = usePreference('swipe-hint', 'show');
  const { title, subtitles, badges, listed } = placesOf(columns);
  const canSwipe = phone && !!actions && rows.some((row) => actions(row).some(isAction));

  return (
    <div className="space-y-3">
      {canSwipe && hint === 'show' && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground [&>svg]:size-5 [&>svg]:shrink-0">
          <Icon name="swipe" />{t('Swipe a card right or left for its actions. Swipe hard to do it at once.')}
        </p>
      )}
      <ul className={grid}>
        {rows.map((row) => {
          const offered = (actions?.(row) ?? []).filter(isAction);
          const free = offered.filter((action) => !action.pending && !action.loading);
          const right = free.find((action) => !action.danger);
          const left = free.find((action) => action.danger) ?? free.find((action) => action !== right);
          const more = details?.(row);
          const open = openId === row.id;

          return (
            <li key={row.id} className="min-w-0">
              <SwipeCard right={phone ? right : undefined} left={phone ? left : undefined} onSwipe={() => { if (hint === 'show') setHint('seen'); }}
                className={cn('flex flex-col gap-3 p-4 text-sm', rowClassName?.(row))}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-base font-semibold break-words">{title.cell(row)}</div>
                    {subtitles.map((column) => {
                      const value = column.cell(row);
                      return !isEmpty(value) && <div key={column.label} className="break-words text-muted-foreground">{value}</div>;
                    })}
                  </div>
                  {badges.map((column) => <div key={column.label} className="pt-0.5">{column.cell(row)}</div>)}
                  {(offered.length > 0 || more) && (
                    <div className="-me-2 -mt-1.5 flex shrink-0">
                      {more && <DetailsButton open={open} onClick={() => toggle(row.id)} />}
                      <RowMenu actions={offered} />
                    </div>
                  )}
                </div>
                {listed.length > 0 && (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3">
                    {listed.map((column) => {
                      const value = column.cell(row);
                      return !isEmpty(value) && (
                        <div key={column.label} className={cn('min-w-0', column.card === 'wide' && 'col-span-2')}>
                          <dt className="text-xs text-muted-foreground">{column.label}</dt>
                          <dd className="break-words">{value}</dd>
                        </div>
                      );
                    })}
                  </dl>
                )}
                {more && open && <div className="overflow-x-auto rounded-lg bg-muted/40 p-3">{more}</div>}
              </SwipeCard>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-3/5'];

function SkeletonRows<T>({ columns, extra }: { columns: Column<T>[]; extra: boolean }) {
  return Array.from({ length: 8 }, (_, i) => (
    <TableRow key={i} className="hover:bg-transparent">
      {columns.map((column, j) => (
        <TableCell key={column.label} className="h-11 py-0"><Skeleton className={cn('h-4', WIDTHS[(i + j) % WIDTHS.length], column.end && 'ms-auto')} /></TableCell>
      ))}
      {extra && <TableCell><Skeleton className="ms-auto size-5" /></TableCell>}
    </TableRow>
  ));
}

function CardsSkeleton<T>({ columns, extra }: { columns: Column<T>[]; extra: boolean }) {
  const { subtitles, badges, listed } = placesOf(columns);
  return (
    <Waiting className={grid}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className={cn(cardStyles, 'flex flex-col gap-3 p-4')}>
          <div className="flex items-start gap-2">
            <div className="flex-1 space-y-0.5">
              <TextSkeleton line="h-6" className={cn('h-4', WIDTHS[i % WIDTHS.length])} />
              {subtitles.map((column) => <TextSkeleton key={column.label} className="w-1/2" />)}
            </div>
            {badges.map((column) => <Skeleton key={column.label} className="mt-0.5 h-6 w-16" />)}
            {extra && <Skeleton className="mt-0.5 size-5" />}
          </div>
          {listed.length > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3">
              {listed.map((column, j) => (
                <div key={column.label} className={cn(column.card === 'wide' && 'col-span-2')}><TextSkeleton line="h-4" className="h-3 w-16" /><TextSkeleton className={WIDTHS[(i + j) % WIDTHS.length]} /></div>
              ))}
            </div>
          )}
        </div>
      ))}
    </Waiting>
  );
}
