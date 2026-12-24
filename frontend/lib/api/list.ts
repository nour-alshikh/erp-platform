import client from './client';

/** Values the API filters a list by. Empty ones are left out. */
export type Filters = Record<string, string | number | null | undefined>;

export interface PageMeta { current_page: number; last_page: number; per_page: number; total: number }
export interface Page<T> { data: T[]; meta: PageMeta }

const clean = (filters: Filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null));

export const listApi = {
  page: <T>(url: string, filters: Filters) => client.get<Page<T>>(url, { params: clean(filters) }).then((r) => r.data),
  /** Every record, for the choices of a select. */
  all: <T>(url: string, filters: Filters) =>
    client.get<{ data: T[] }>(url, { params: { ...clean(filters), all: 1 } }).then((r) => r.data.data),
};
