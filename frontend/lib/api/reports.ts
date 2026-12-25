import client from './client';

export type VatSource = 'invoice' | 'pos_transaction' | 'credit_note' | 'pos_return' | 'grn' | 'debit_note' | 'fixed_asset' | 'asset_disposal';

export interface VatSection {
  rows: { source: VatSource; net: number; tax: number }[];
  net: number;
  tax: number;
}

/** All amounts in cents. */
export interface VatReturn {
  from_date: string;
  to_date: string;
  sales: VatSection;
  purchases: VatSection;
  payable: number;
  /** VAT accounts changed by vouchers and manual entries. */
  other: { vat_payable: number; vat_receivable: number };
}

export type SalesGroup = 'customer' | 'product' | 'month' | 'day';

/** Amounts in cents, before VAT and in the company's currency. */
export interface SalesSums {
  documents: number;
  /** Sold less returned. */
  qty: number;
  sales: number;
  returns: number;
  net: number;
  cost: number;
  profit: number;
  /** % of the net sales; null when nothing was left. */
  margin: number | null;
}

export interface SalesReport {
  group: SalesGroup;
  from_date: string;
  to_date: string;
  /** Name: a customer (null for cashier sales), a product, "2026-03" or "2026-03-05". */
  rows: (SalesSums & { id: number | null; name: string | null })[];
  total: SalesSums;
}

export const reportsApi = {
  sales: (params: { group: SalesGroup; from: string; to: string }) =>
    client.get<{ data: SalesReport }>('/reports/sales', { params }).then((r) => r.data.data),
  trialBalance:    (params?: { from?: string; to?: string }) =>
    client.get('/reports/trial-balance', { params }),
  incomeStatement: (params?: { from?: string; to?: string; branch_id?: string }) =>
    client.get('/reports/income-statement', { params }),
  vatReturn: (params: { from: string; to: string }) =>
    client.get<{ data: VatReturn }>('/reports/vat-return', { params }).then((r) => r.data.data),
  balanceSheet:    (params?: { as_of?: string }) =>
    client.get('/reports/balance-sheet', { params }),
  arAging:         () => client.get('/reports/ar-aging'),
  apAging:         () => client.get('/reports/ap-aging'),
};
