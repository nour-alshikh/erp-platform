'use client';

import { useCallback, useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listApi, type Filters } from '../api/list';

/* eslint-disable @typescript-eslint/no-explicit-any -- most records have no type yet */

/** One page of a list. The page before stays on screen until the next one arrives. */
export const useList = <T = any>(key: string, url: string, filters: Filters) =>
  useQuery({ queryKey: [key, 'list', url, filters], queryFn: () => listApi.page<T>(url, filters), placeholderData: keepPreviousData });

/** All records, for the choices of a select. */
export const useOptions = <T = any>(key: string, url: string, filters: Filters = {}) =>
  useQuery({ queryKey: [key, 'all', url, filters], queryFn: () => listApi.all<T>(url, filters) });

export interface ListState {
  filters: Record<string, string>;
  /** True when anything other than the page number is chosen. */
  filtered: boolean;
  set: (changes: Record<string, string>) => void;
  setPage: (page: number) => void;
  clear: () => void;
}

/**
 * The search, filters and page of a list. They live in the address, so a link can open a filtered list,
 * and going back to the list finds it as it was. `names` must not change between renders.
 */
export function useListState(...names: string[]): ListState {
  const params = useSearchParams();
  const pathname = usePathname();
  const known = names.join();

  const filters = useMemo(() => Object.fromEntries(
    ['search', 'page', ...known.split(',')].filter((name) => params.get(name)).map((name) => [name, params.get(name)!]),
  ), [params, known]);

  const change = useCallback((changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    next.delete('page');
    Object.entries(changes).forEach(([name, value]) => (value ? next.set(name, value) : next.delete(name)));
    window.history.replaceState(null, '', next.size ? `${pathname}?${next}` : pathname);
  }, [pathname]);

  return {
    filters,
    filtered: Object.keys(filters).some((name) => name !== 'page'),
    set: change,
    setPage: (page) => change({ page: page > 1 ? String(page) : '' }),
    clear: () => change(Object.fromEntries(Object.keys(filters).map((name) => [name, '']))),
  };
}
