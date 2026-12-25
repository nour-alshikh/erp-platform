import client from './client';

export type VoucherType = 'receipt' | 'payment';
export type PartyType = 'customer' | 'vendor' | 'employee';
export type VoucherMethod = 'cash' | 'bank' | 'cheque' | 'card';

export interface AllocationInput {
  document_id: number;
  amount: number; // cents
}

export interface VoucherPayload {
  type: VoucherType;
  date: string;
  amount: number; // cents
  /** Left out for the company's own. */
  currency?: string;
  exchange_rate?: number;
  method: VoucherMethod;
  cash_account_id: number;
  reference?: string;
  notes?: string;
  branch_id?: number;
  party_type?: PartyType;
  party_id?: number;
  counter_account_id?: number;
  allocations?: AllocationInput[];
}

interface AccountRef {
  id: number;
  code: string;
  name: string;
}

export interface Voucher {
  id: number;
  type: VoucherType;
  number: string;
  date: string;
  amount: number;
  /** Null for the company's own. */
  currency: string | null;
  exchange_rate: number;
  /** The amount in the company's currency. */
  base_amount: number;
  /** In the company's currency. Above zero: a gain on a receipt, a loss on a payment. */
  exchange_difference: number;
  /** Customer or vendor money not applied to a document yet. */
  unallocated: number;
  method: VoucherMethod;
  reference: string | null;
  notes: string | null;
  branch: { id: number; name: string } | null;
  party_type: PartyType | null;
  party: { id: number; name: string } | null;
  /** Set when the voucher pays back the credit left on a return. */
  return_note: { id: number; type: 'credit' | 'debit'; number: string } | null;
  cash_account: AccountRef | null;
  counter_account: AccountRef | null;
  status: 'posted' | 'cancelled';
  cancelled_on: string | null;
  journal_entry_id: number | null;
  cancel_journal_entry_id: number | null;
  allocations: { id: number; document_id: number; number: string | null; amount: number }[];
  company?: { name: string; address: string | null; tax_number: string | null; currency: string; logo: string | null };
}

export interface OpenDocument {
  id: number;
  number: string;
  date: string;
  due_date: string | null;
  currency: string | null;
  exchange_rate: number;
  total: number;
  balance_due: number;
}

export interface StatementRow {
  date: string;
  reference: string | null;
  debit: number;
  credit: number;
  balance: number;
  /** Ledger rows */
  entry_id?: number;
  description?: string | null;
  /** Customer and vendor statement rows */
  id?: number;
  kind?: 'invoice' | 'bill' | 'voucher' | 'voucher_cancelled' | 'invoice_cancelled' | 'credit_note' | 'debit_note' | 'credit_note_cancelled' | 'debit_note_cancelled' | 'exchange_difference';
}

export interface Statement {
  from_date: string;
  to_date: string;
  opening_balance: number;
  closing_balance: number;
  total_debit: number;
  total_credit: number;
  rows: StatementRow[];
  party?: { id: number; type: PartyType; name: string };
  account?: AccountRef & { type: string };
}

export interface Period {
  from: string;
  to: string;
}

/** Drops empty filters so the API does not try to validate them. */
const clean = (params: object) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));

export const vouchersApi = {
  get: (id: number) => client.get<{ data: Voucher }>(`/accounting/vouchers/${id}`).then((r) => r.data.data),
  create: (data: VoucherPayload) =>
    client.post<{ data: Voucher }>('/accounting/vouchers', data).then((r) => r.data.data),
  allocate: (id: number, data: { date: string; allocations: AllocationInput[] }) =>
    client.post<{ data: Voucher }>(`/accounting/vouchers/${id}/allocate`, data).then((r) => r.data.data),
  cancel: (id: number) =>
    client.post<{ data: Voucher }>(`/accounting/vouchers/${id}/cancel`, {}).then((r) => r.data.data),
  parties: (type: PartyType) =>
    client.get<{ data: { id: number; name: string }[] }>('/accounting/vouchers/parties', { params: { type } })
      .then((r) => r.data.data),
  openDocuments: (type: PartyType, partyId: number) =>
    client.get<{ data: OpenDocument[] }>('/accounting/vouchers/open-documents', { params: { type, party_id: partyId } })
      .then((r) => r.data.data),

  ledger: (accountId: number, period: Period) =>
    client.get<{ data: Statement }>('/accounting/ledger', { params: clean({ account_id: accountId, ...period }) })
      .then((r) => r.data.data),
  statement: (type: 'customer' | 'vendor', id: number, period: Period) =>
    client.get<{ data: Statement }>(
      type === 'customer' ? `/sales/customers/${id}/statement` : `/purchasing/vendors/${id}/statement`,
      { params: clean(period) },
    ).then((r) => r.data.data),
};
