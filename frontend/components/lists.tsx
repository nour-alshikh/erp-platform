'use client';

import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import type { PageMeta } from '@/lib/api/list';
import type { ListState } from '@/lib/hooks/useList';
import { PAGE_SIZES, useIsPhone, useListView } from '@/lib/hooks/usePreference';
import { t, term } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { ExportMenu } from '@/components/ExportButtons';
import { SelectField } from '@/components/forms';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { cardStyles } from '@/components/ui/card';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Sheet } from '@/components/ui/sheet';

/** Reports what was typed after a short pause, so that each letter is not a request. */
export function SearchBox({ value, onChange, placeholder = t('Search…'), className }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const reported = useRef(value);

  // Changed from outside, by a link or by clearing the filters.
  useEffect(() => {
    if (value !== reported.current) {
      reported.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text.trim() === reported.current) return;
    const timer = setTimeout(() => {
      reported.current = text.trim();
      onChange(text.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [text, onChange]);

  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <span className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground [&>svg]:size-4.5"><Icon name="search" /></span>
      <Input type="search" className="ps-9" aria-label={t('Search')} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  );
}

/** For short lists that arrive whole: does any of the values contain the text? */
export const matches = (search: string, ...values: (string | null | undefined)[]) =>
  values.some((value) => value?.toLowerCase().includes(search.toLowerCase()));

/** Filter by one value. Without `options`, the choices are API words given in `values`. */
export function FilterSelect({ list, name, all, values = [], options, className }: {
  list: ListState;
  name: string;
  /** The choice that does not filter, such as "All statuses". */
  all: string;
  values?: string[];
  options?: { value: string | number; label: string }[];
  className?: string;
}) {
  return (
    <SelectField className={className} aria-label={all} value={list.filters[name] ?? ''} onChange={(e) => list.set({ [name]: e.target.value })}>
      <option value="">{all}</option>
      {(options ?? values.map((value) => ({ value, label: term(value) }))).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </SelectField>
  );
}

/** The box above a list that holds its search, filters and export. */
export const Toolbar = ({ children }: { children: ReactNode }) => (
  <div className={cn(cardStyles, 'flex flex-wrap items-center gap-2 p-3 print:hidden')}>{children}</div>
);

/** Something a list can be sorted by. */
export interface SortChoice { value: string; label: string }

/** Up, then down, then back to the usual order. */
export const nextSort = (current: string | undefined, name: string) =>
  current === name ? `-${name}` : current === `-${name}` ? '' : name;

/** Cards have no headers to press. */
function SortMenu({ list, sorts }: { list: ListState; sorts: SortChoice[] }) {
  const current = list.filters.sort;
  return (
    <ActionMenu
      label={t('Sort')} variant="outline" size="icon" aria-pressed={!!current || undefined}
      actions={sorts.map(({ value, label }) => ({
        icon: current === value ? 'arrow_upward' : current === `-${value}` ? 'arrow_downward' : 'unfold_more',
        label, selected: current === value || current === `-${value}`,
        onSelect: () => list.set({ sort: nextSort(current, value) }),
      }))}
    >
      <Icon name="swap_vert" />
    </ActionMenu>
  );
}

function ViewButton() {
  const [view, setView] = useListView();
  const cards = view === 'cards';
  return (
    <IconButton variant="outline" className="size-10" icon={cards ? 'table_rows' : 'grid_view'}
      label={cards ? t('Show as a table') : t('Show as cards')} onClick={() => setView(cards ? 'table' : 'cards')} />
  );
}

/**
 * The row above a list: search, filters, order, table or cards, and export. The period and the filters in `children`
 * are behind a button: under the row on a wide screen, and in a sheet on a phone.
 */
export function ListFilters({ list, placeholder, dates, exportName, exportFilters, sorts, views, search = true, children }: {
  list: ListState;
  /** What the search looks in. */
  placeholder?: string;
  dates?: boolean;
  exportName?: string;
  /** Filters the page always applies, on top of the chosen ones. */
  exportFilters?: Record<string, string>;
  /** `DataTable` fills these in. */
  sorts?: SortChoice[];
  views?: boolean;
  /** False for a list that cannot be searched. */
  search?: boolean;
  children?: ReactNode;
}) {
  const { filters, set } = list;
  const phone = useIsPhone();
  const [view] = useListView();
  const [open, setOpen] = useState(false);
  const hasFilters = dates || Children.toArray(children).length > 0;

  const fields = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] sm:items-end">
      {dates && (['date_from', 'date_to'] as const).map((name) => (
        <label key={name} className="grid gap-1 text-xs font-medium text-muted-foreground">
          {name === 'date_from' ? t('From') : t('To')}
          <DateField className="text-foreground" value={filters[name] ?? ''} onChange={(e) => set({ [name]: e.target.value })} />
        </label>
      ))}
      {children}
    </div>
  );
  const clear = <Button type="button" variant="ghost" disabled={!list.filtered} onClick={list.clear}><Icon name="filter_alt_off" />{t('Clear filters')}</Button>;

  return (
    <div className={cn(cardStyles, 'print:hidden')}>
      <div className="flex flex-wrap items-center gap-2 p-3">
        {search && <SearchBox className="sm:w-72" value={filters.search ?? ''} onChange={(text) => set({ search: text })} placeholder={placeholder} />}
        {hasFilters && (
          <Button type="button" variant={list.active ? 'secondary' : 'outline'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name="filter_list" />{t('Filters')}
            {list.active > 0 && <span className="grid size-5 place-items-center rounded-full bg-tertiary text-xs text-tertiary-foreground">{formatNumber(list.active)}</span>}
          </Button>
        )}
        {list.filtered && !phone && clear}
        <div className="ms-auto flex items-center gap-2">
          {view === 'cards' && views && !!sorts?.length && <SortMenu list={list} sorts={sorts} />}
          {views && <ViewButton />}
          {exportName && <ExportMenu name={exportName} filters={{ ...filters, ...exportFilters }} />}
        </div>
      </div>
      {hasFilters && (phone ? (
        <Sheet open={open} onOpenChange={setOpen} title={t('Filters')}
          footer={<>{clear}<Button type="button" onClick={() => setOpen(false)}><Icon name="check" />{t('Show the results')}</Button></>}>
          {fields}
        </Sheet>
      ) : (
        <Collapsible.Root open={open}>
          <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-in-out data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none">
            <div className="border-t p-3">{fields}</div>
          </Collapsible.Panel>
        </Collapsible.Root>
      ))}
    </div>
  );
}

/** The pages to offer: the first, the last and those around this one. Null stands for the ones left out. */
function pagesAround(page: number, last: number): (number | null)[] {
  const near = Array.from({ length: last }, (_, i) => i + 1).filter((n) => n === 1 || n === last || Math.abs(n - page) <= 1);
  return near.flatMap((n, i) => {
    const gap = i ? n - near[i - 1] : 1;
    return gap === 1 ? [n] : gap === 2 ? [n - 1, n] : [null, n];
  });
}

/** Under a list: how many records, how many on a page, and the other pages. Also where a list that failed to load says so. */
export function ListPager({ list, query }: {
  list: ListState;
  query: { data?: { meta: PageMeta }; isError: boolean };
}) {
  const { setPage } = list;
  const meta = query.data?.meta;
  const beyondLast = !!meta && meta.current_page > meta.last_page;

  // The only record of the last page was deleted, or a filter in a link has fewer pages.
  useEffect(() => {
    if (beyondLast) setPage(meta.last_page);
  }); // eslint-disable-line react-hooks/exhaustive-deps -- setPage is new every time, and the condition ends it

  if (query.isError) return <p className="text-sm text-destructive">{t('Could not load the list. Check your connection and the filters, then try again.')}</p>;
  if (!meta?.total) return null;

  const { current_page: page, last_page: last, per_page: size, total } = meta;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground print:hidden">
      <span>{t('{from}–{to} of {total}', { from: formatNumber((page - 1) * size + 1), to: formatNumber(Math.min(page * size, total)), total: formatNumber(total) })}</span>
      {total > PAGE_SIZES[0] && (
        <div className="flex items-center gap-2">
          <span>{t('Rows per page')}</span>
          <SelectField className="w-20" aria-label={t('Rows per page')} value={list.filters.per_page ?? size} onChange={(e) => list.setPageSize(Number(e.target.value))}>
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{formatNumber(n)}</option>)}
          </SelectField>
        </div>
      )}
      {last > 1 && (
        <nav aria-label={t('Pages')} className="ms-auto flex items-center gap-1 text-foreground">
          <IconButton icon="chevron_left" label={t('Previous')} disabled={page <= 1} onClick={() => setPage(page - 1)} />
          {pagesAround(page, last).map((n, i) => (n === null
            ? <span key={`gap-${i}`} className="w-5 text-center text-muted-foreground">…</span>
            : (
              <Button key={n} type="button" size="icon-sm" variant={n === page ? 'secondary' : 'ghost'} aria-label={t('Page {page}', { page: formatNumber(n) })}
                aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{formatNumber(n)}</Button>
            )))}
          <IconButton icon="chevron_right" label={t('Next')} disabled={page >= last} onClick={() => setPage(page + 1)} />
        </nav>
      )}
    </div>
  );
}
