import client from './client';

/** Twelve amounts in cents, from the first month of the financial year. */
export interface BudgetLine { account_id: number; amounts: number[] }

export interface Budget {
  id: number;
  year_start: string;
  /** "2026", or "2026/2027" when the year does not start in January. */
  year: string;
  /** 2026-01 … 2026-12 */
  months: string[];
  /** Null for the whole company. */
  branch: { id: number; name: string } | null;
  revenue: number;
  expenses: number;
  profit: number;
  /** Only when one budget is asked for. */
  lines?: BudgetLine[];
}

export interface BudgetPayload { year_start: string; branch_id?: number; lines: BudgetLine[] }

export interface Compared {
  budget: number;
  actual: number;
  difference: number;
  /** Null when nothing was planned. */
  percent: number | null;
  is_good: boolean;
}

export type BudgetTotals = Record<'revenue' | 'expenses' | 'profit', Compared>;

export interface BudgetReportRow extends Compared {
  account_id: number;
  code: string;
  name: string;
  type: 'income' | 'expense';
  year_budget: number;
  is_planned: boolean;
}

export type BudgetReport = { budgets: []; budget: null } | {
  budgets: Budget[];
  budget: Budget;
  from: string;
  to: string;
  rows: BudgetReportRow[];
  totals: BudgetTotals;
  months: (BudgetTotals & { month: string })[];
};

export interface BudgetReportQuery { budget_id?: number; from_month?: string; to_month?: string }

export const budgetsApi = {
  list: () => client.get<{ data: Budget[] }>('/budgets').then((r) => r.data.data),
  get: (id: number) => client.get<{ data: Budget }>(`/budgets/${id}`).then((r) => r.data.data),
  save: ({ id, data }: { id: number | null; data: BudgetPayload }) =>
    (id ? client.put<{ data: Budget }>(`/budgets/${id}`, { lines: data.lines }) : client.post<{ data: Budget }>('/budgets', data)).then((r) => r.data.data),
  remove: (id: number) => client.delete(`/budgets/${id}`),
  /** What really happened in the year before this one. */
  lastYear: (params: { year_start: string; branch_id?: number }) =>
    client.get<{ data: BudgetLine[] }>('/budgets/suggestion', { params }).then((r) => r.data.data),
  report: (params: BudgetReportQuery) => client.get<{ data: BudgetReport }>('/reports/budget', { params }).then((r) => r.data.data),
};
