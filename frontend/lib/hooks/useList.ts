'use client';

import { useCallback, useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listApi, type Filters } from '../api/list';
import { usePageSize } from './usePreference';

/* eslint-disable @typescript-eslint/no-explicit-any -- most records have no type yet */

/** One page of a list. The page before stays on screen until the next one arrives. */
export const useList = <T = any>(key: string, url: string, filters: Filters) =>
  useQuery({ queryKey: [key, 'list', url, filters], queryFn: () => listApi.page<T>(url, filters), placeholderData: keepPreviousData });

/** All records, for the choices of a select. */
export const useOptions = <T = any>(key: string, url: string, filters: Filters = {}) =>
  useQuery({ queryKey: [key, 'all', url, filters], queryFn: () => listApi.all<T>(url, filters) });

export interface ListState {
  /** What the API is asked for: search, filters, sort, page and rows per page. */
  filters: Record<string, string>;
  /** Something is searched or filtered. */
  filtered: boolean;
  /** How many filters are chosen, without the search. */
  active: number;
  set: (changes: Record<string, string>) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  clear: () => void;
}

/** The names in `filters` that do not hide any record. */
const NOT_FILTERS = ['page', 'per_page', 'sort'];

/** What follows from the filters of any list, in the address or not. */
export const filterFacts = (filters: Record<string, string>) => {
  const names = Object.keys(filters).filter((name) => filters[name] && !NOT_FILTERS.includes(name));
  return { names, filtered: names.length > 0, active: names.filter((name) => name !== 'search').length };
};

/**
 * The search, filters, order and page of a list. They live in the address, so a link can open a filtered list,
 * and going back to the list finds it as it was. `names` must not change between renders.
 */
export function useListState(...names: string[]): ListState {
  const params = useSearchParams();
  const pathname = usePathname();
  const known = names.join();
  const [pageSize, setPageSize] = usePageSize();

  const filters = useMemo(() => ({
    ...Object.fromEntries(['search', 'sort', 'page', ...known.split(',')].filter((name) => params.get(name)).map((name) => [name, params.get(name)!])),
    per_page: String(pageSize),
  }), [params, known, pageSize]);

  const change = useCallback((changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    next.delete('page');
    Object.entries(changes).forEach(([name, value]) => (value ? next.set(name, value) : next.delete(name)));
    window.history.replaceState(null, '', next.size ? `${pathname}?${next}` : pathname);
  }, [pathname]);

  const { names: chosen, filtered, active } = filterFacts(filters);

  return {
    filters,
    filtered,
    active,
    set: change,
    setPage: (page) => change({ page: page > 1 ? String(page) : '' }),
    setPageSize: (size) => { setPageSize(size); change({}); },
    clear: () => change(Object.fromEntries(chosen.map((name) => [name, '']))),
  };
}
