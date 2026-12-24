import client from './client';
import type { AccountType } from '../types/accounting';

export interface OpeningStatus {
  is_saved: boolean;
  date: string | null;
  journal_entry_id: number | null;
}

interface Named { id: number; name: string }

export interface OpeningAccount extends Named { code: string; type: AccountType }

export interface OpeningChoices {
  accounts: OpeningAccount[];
  customers: Named[];
  vendors: Named[];
  products: (Named & { sku: string; cost_price: number })[];
  warehouses: Named[];
}

export interface OpeningDocument {
  party_id: number;
  number: string | null;
  date: string;
  due_date: string | null;
  amount: number; // cents
}

export interface OpeningPayload {
  date: string;
  accounts: { account_id: number; debit: number; credit: number }[];
  invoices: OpeningDocument[];
  bills: OpeningDocument[];
  stock: { product_id: number; warehouse_id: number; qty: number; unit_cost: number }[];
}

const URL = '/accounting/opening-balances';

export const openingApi = {
  status: () => client.get<{ data: OpeningStatus }>(URL).then((r) => r.data.data),
  choices: () => client.get<{ data: OpeningChoices }>(`${URL}/choices`).then((r) => r.data.data),
  save: (data: OpeningPayload) => client.post<{ data: OpeningStatus }>(URL, data).then((r) => r.data.data),
};
