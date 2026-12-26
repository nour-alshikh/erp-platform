'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import type { PageMeta } from '@/lib/api/list';
import type { ListState } from '@/lib/hooks/useList';
import { t, term } from '@/lib/i18n';
import { formatNumber } from '@/lib/utils/money';
import { cn } from '@/lib/utils';
import { ExportButtons } from '@/components/ExportButtons';
import { NativeSelect } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';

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
      <Search className="absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" className="ps-8" aria-label={t('Search')} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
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
    <NativeSelect className={cn('w-auto max-w-52', className)} aria-label={all} value={list.filters[name] ?? ''} onChange={(e) => list.set({ [name]: e.target.value })}>
      <option value="">{all}</option>
      {(options ?? values.map((value) => ({ value, label: term(value) }))).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </NativeSelect>
  );
}

/** The box above a list that holds its search, filters and export. */
export const Toolbar = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 print:hidden">{children}</div>
);

/** The row above a list: search, period, other filters and export. */
export function ListFilters({ list, placeholder, dates, exportName, exportFilters, children }: {
  list: ListState;
  /** What the search looks in. */
  placeholder?: string;
  dates?: boolean;
  exportName?: string;
  /** Filters the page always applies, on top of the chosen ones. */
  exportFilters?: Record<string, string>;
  children?: ReactNode;
}) {
  const { filters, set } = list;

  return (
    <Toolbar>
      <SearchBox value={filters.search ?? ''} onChange={(search) => set({ search })} placeholder={placeholder} />
      {dates && (['date_from', 'date_to'] as const).map((name) => (
        <label key={name} className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {name === 'date_from' ? t('From') : t('To')}
          <Input type="date" className="w-36" value={filters[name] ?? ''} onChange={(e) => set({ [name]: e.target.value })} />
        </label>
      ))}
      {children}
      {list.filtered && <Button variant="ghost" size="sm" onClick={list.clear}><Icon name="filter_alt_off" />{t('Clear filters')}</Button>}
      {exportName && <ExportButtons className="ms-auto" name={exportName} filters={{ ...filters, ...exportFilters }} />}
    </Toolbar>
  );
}

/** Under a list: how many records, and the other pages. Also where a list that failed to load says so. */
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

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
      <span className="me-auto text-muted-foreground">{t('Records: {count}', { count: formatNumber(meta.total) })}</span>
      {meta.last_page > 1 && (
        <>
          <span className="text-muted-foreground">
            {t('Page {page} of {last}', { page: formatNumber(meta.current_page), last: formatNumber(meta.last_page) })}
          </span>
          <Button size="sm" variant="outline" disabled={meta.current_page <= 1} onClick={() => setPage(meta.current_page - 1)}><Icon name="chevron_left" />{t('Previous')}</Button>
          <Button size="sm" variant="outline" disabled={meta.current_page >= meta.last_page} onClick={() => setPage(meta.current_page + 1)}>{t('Next')}<Icon name="chevron_right" /></Button>
        </>
      )}
    </div>
  );
}
