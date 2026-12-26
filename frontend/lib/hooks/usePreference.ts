'use client';

import { useCallback, useSyncExternalStore } from 'react';

const watchers = new Set<() => void>();
const watch = (changed: () => void) => {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
};
const read = (name: string) => {
  try { return localStorage.getItem(name); } catch { return null; }
};

/** A choice this browser remembers. Every place that uses the same name changes with it. */
export function usePreference(name: string, fallback: string) {
  const value = useSyncExternalStore(watch, () => read(name) ?? fallback, () => fallback);
  const set = useCallback((next: string) => {
    try { localStorage.setItem(name, next); } catch { /* It is then forgotten when the page closes. */ }
    watchers.forEach((changed) => changed());
  }, [name]);
  return [value, set] as const;
}

const PHONE = '(max-width: 767px)';
const watchWidth = (changed: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

export const useIsPhone = () => useSyncExternalStore(watchWidth, () => window.matchMedia(PHONE).matches, () => false);

export type ListView = 'table' | 'cards';

/** How lists are shown. Phones start with cards, and remember their own choice. */
export function useListView() {
  const phone = useIsPhone();
  const [view, setView] = usePreference(phone ? 'list-view-phone' : 'list-view', phone ? 'cards' : 'table');
  return [view === 'cards' ? 'cards' : 'table', setView as (view: ListView) => void] as const;
}

export const PAGE_SIZES = [10, 25, 50, 100];

/** Rows per page, for every list. */
export function usePageSize() {
  const [value, set] = usePreference('list-page-size', String(PAGE_SIZES[0]));
  return [PAGE_SIZES.includes(Number(value)) ? Number(value) : PAGE_SIZES[0], (size: number) => set(String(size))] as const;
}
