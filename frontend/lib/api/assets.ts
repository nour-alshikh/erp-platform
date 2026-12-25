import client from './client';

export type AssetCategory = 'land' | 'building' | 'vehicle' | 'machinery' | 'computer' | 'furniture' | 'other';
export type AssetStatus = 'active' | 'sold' | 'scrapped' | 'cancelled';
/** Paid from cash or bank, bought on credit, or owned before it was entered here. */
export type AssetSource = 'cash' | 'vendor' | 'owned';

/** What can be changed after an asset is saved. Amounts are in cents. */
export interface AssetDetails {
  name: string;
  category: AssetCategory;
  serial_number?: string;
  notes?: string;
  branch_id?: number;
  /** Left out for what does not lose value. */
  life_months?: number;
  salvage_value?: number;
  depreciation_from?: string;
}

export interface NewAsset extends AssetDetails {
  source: AssetSource;
  purchase_date: string;
  cost: number;
  tax_rate?: number;
  cash_account_id?: number;
  vendor_id?: number;
  recorded_on?: string;
  opening_depreciation?: number;
  counter_account_id?: number;
}

export interface Disposal {
  type: 'sold' | 'scrapped';
  date: string;
  price?: number;
  tax_rate?: number;
  cash_account_id?: number;
}

export interface FixedAsset {
  id: number;
  number: string;
  name: string;
  category: AssetCategory;
  serial_number: string | null;
  notes: string | null;
  branch: { id: number; name: string } | null;
  source: AssetSource;
  purchase_date: string;
  recorded_on: string;
  cost: number;
  tax: number;
  salvage_value: number;
  opening_depreciation: number;
  life_months: number | null;
  depreciation_from: string | null;
  monthly_depreciation: number;
  accumulated_depreciation: number;
  has_depreciated: boolean;
  book_value: number;
  status: AssetStatus;
  disposed_on: string | null;
  sale_price: number | null;
  sale_tax: number | null;
  /** Posted with the sale. Negative when too much was taken before it. */
  disposal_depreciation: number | null;
  /** Below zero is a loss. */
  disposal_gain: number | null;
  cancelled_on: string | null;
  journal_entry_id: number | null;
  disposal_entry_id: number | null;
  cancel_journal_entry_id: number | null;
  /** Only when one asset is asked for. */
  bill?: { number: string; vendor: string | null } | null;
  depreciation?: { id: number; month: string; amount: number; journal_entry_id: number | null }[];
}

export interface AssetSummary {
  count: number;
  cost: number;
  accumulated: number;
  book_value: number;
  last_run_id: number | null;
  last_month: string | null;
  /** Finished months that were not recorded. */
  due: { month: string; amount: number }[];
}

export interface DepreciationRun {
  id: number;
  month: string;
  amount: number;
  status: 'posted' | 'cancelled';
  journal_entry_id: number | null;
  lines: { id: number; asset_id: number; number: string | null; name: string | null; amount: number }[];
}

const ASSETS = '/assets/fixed-assets';
const RUNS = '/assets/depreciation';
const one = (r: { data: { data: FixedAsset } }) => r.data.data;

export const assetsApi = {
  get: (id: number) => client.get<{ data: FixedAsset }>(`${ASSETS}/${id}`).then(one),
  create: (data: NewAsset) => client.post<{ data: FixedAsset }>(ASSETS, data).then(one),
  update: ({ id, ...data }: AssetDetails & { id: number }) => client.put<{ data: FixedAsset }>(`${ASSETS}/${id}`, data).then(one),
  dispose: ({ id, ...data }: Disposal & { id: number }) => client.post<{ data: FixedAsset }>(`${ASSETS}/${id}/dispose`, data).then(one),
  undoDisposal: (id: number) => client.post<{ data: FixedAsset }>(`${ASSETS}/${id}/undo-disposal`, {}).then(one),
  cancel: (id: number) => client.post<{ data: FixedAsset }>(`${ASSETS}/${id}/cancel`, {}).then(one),

  summary: () => client.get<{ data: AssetSummary }>('/assets/summary').then((r) => r.data.data),
  /** `through` is a month: 2026-03. */
  depreciate: (through: string) => client.post(RUNS, { through }),
  undoRun: (id: number) => client.post(`${RUNS}/${id}/cancel`, {}),
};
