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

export const reportsApi = {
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
