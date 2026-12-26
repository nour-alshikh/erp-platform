import client from './client';

export type OverviewModule = 'sales' | 'purchasing' | 'inventory' | 'accounting' | 'hr' | 'crm';

/** One line of a list. Which of the others it has depends on the list. */
export interface OverviewRow {
  id: number | string | null;
  name: string | null;
  value?: number;
  count?: number;
  number?: string | null;
  type?: string | null;
  date?: string;
  until?: string;
  warehouse?: string;
  branch?: string | null;
  reorder_point?: number;
  lead_id?: number | null;
  opportunity_id?: number | null;
}

/** The same shape for every module. A figure or a task the user may not see is left out. */
export interface Overview {
  figures: Record<string, number | string | null>;
  tasks: Record<string, number>;
  /** One row per month ("2026-03") or per day ("2026-03-05"). */
  trend: ({ date: string } & Record<string, number | string>)[];
  lists: Record<string, OverviewRow[]>;
}

export const overviewApi = {
  get: (module: OverviewModule): Promise<Overview> => client.get(`/overview/${module}`).then((r) => r.data.data),
};
