import client from './client';

interface Amounts { number: string; party: string | null; amount: number; currency: string | null; due_date: string; /** Negative: days late. */ days: number }

export type AppNotification = { key: string; read: boolean } & (
  | { type: 'low_stock'; data: { product_name: string; warehouse_name: string; qty: number; reorder_point: number } }
  | { type: 'invoice_overdue' | 'bill_due'; data: Amounts }
  | { type: 'depreciation_due'; data: { month: string; amount: number } }
  | { type: 'over_budget'; data: { budget_id: number; account_id: number; account: string; branch: string | null; budget: number; actual: number; month: string } }
  | { type: 'follow_up_due'; data: { type: string; party: string | null; due_on: string; notes: string | null; lead_id: number | null; opportunity_id: number | null } }
  | { type: 'leave_pending'; data: { employee: string | null; type: string | null; from: string; to: string } }
);

export const notificationsApi = {
  list: () => client.get<{ data: AppNotification[] }>('/notifications').then((r) => r.data.data),
  markRead: (keys: string[]) => client.post('/notifications/read', { keys }),
};
