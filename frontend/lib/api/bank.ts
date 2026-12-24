import client from './client';
import type { Voucher, PartyType } from './vouchers';

export interface BankAccount {
  id: number;
  account_id: number;
  code: string;
  name: string;
  is_active: boolean;
  bank_name: string | null;
  account_number: string | null;
  iban: string | null;
  /** In our books. */
  balance: number;
  unmatched_lines: number;
  reconciled_to: string | null;
  last_statement: { to_date: string; closing_balance: number } | null;
}

export interface BankAccountPayload {
  /** An account already in the chart of accounts; without it a new one is added. */
  account_id?: number;
  name?: string;
  bank_name: string | null;
  account_number: string | null;
  iban: string | null;
}

export interface BankStatement {
  id: number;
  bank_account_id: number;
  from_date: string;
  to_date: string;
  opening_balance: number;
  closing_balance: number;
  status: 'open' | 'closed';
  file_name: string | null;
  lines_count?: number;
  unmatched_count?: number;
}

interface Line {
  id: number;
  match_id: number | null;
  date: string;
  description: string | null;
  reference: string | null;
  /** Cents: money in is positive, money out is negative. */
  amount: number;
}

export interface BankLine extends Line { is_opening: boolean }

/** `on_later`: matched with a later statement, so it was only outstanding at the end of this one. */
export interface BookLine extends Line { entry_id: number; on_later: boolean }

export interface Reconciliation extends BankStatement {
  account: { id: number; code: string; name: string };
  is_last: boolean;
  book_balance: number;
  outstanding_in: number;
  outstanding_out: number;
  unmatched_bank: number;
  bank_lines: BankLine[];
  book_lines: BookLine[];
}

export type ColumnRole = 'date' | 'description' | 'reference' | 'amount' | 'money_in' | 'money_out';
export type DateOrder = 'dmy' | 'mdy' | 'ymd';

export interface FilePreview {
  rows: string[][];
  header_row: number;
  columns: Partial<Record<ColumnRole, number>>;
  date_order: DateOrder;
  total_rows: number;
}

export interface ImportPayload {
  file: File;
  bank_account_id: number;
  from_date?: string;
  to_date: string;
  opening_balance?: number;
  closing_balance: number;
  header_row: number;
  date_order: DateOrder;
  columns: Partial<Record<ColumnRole, number>>;
}

export interface BankVoucherPayload {
  line_id: number;
  counter_account_id?: number;
  party_type?: PartyType;
  party_id?: number;
  notes?: string;
}

// The client sends JSON by default, which would turn the file into text.
const withFile = { headers: { 'Content-Type': 'multipart/form-data' } };
const ACCOUNTS = '/accounting/bank-accounts';
const STATEMENTS = '/accounting/bank-statements';

const statement = (r: { data: { data: Reconciliation } }) => r.data.data;

export const bankApi = {
  accounts: () => client.get<{ data: BankAccount[] }>(ACCOUNTS).then((r) => r.data.data),
  account: (id: number) =>
    client.get<{ data: { account: BankAccount; statements: BankStatement[] } }>(`${ACCOUNTS}/${id}`).then((r) => r.data.data),
  saveAccount: (id: number | null, data: BankAccountPayload) => (id ? client.put(`${ACCOUNTS}/${id}`, data) : client.post(ACCOUNTS, data)),

  preview: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return client.post<{ data: FilePreview }>(`${STATEMENTS}/preview`, form, withFile).then((r) => r.data.data);
  },
  import: ({ file, columns, ...data }: ImportPayload) => {
    const form = new FormData();
    form.append('file', file);
    Object.entries(data).forEach(([name, value]) => value !== undefined && form.append(name, String(value)));
    Object.entries(columns).forEach(([role, index]) => form.append(`columns[${role}]`, String(index)));
    return client.post<{ data: BankStatement }>(STATEMENTS, form, withFile).then((r) => r.data.data);
  },

  statement: (id: number) => client.get<{ data: Reconciliation }>(`${STATEMENTS}/${id}`).then(statement),
  deleteStatement: (id: number) => client.delete(`${STATEMENTS}/${id}`),
  autoMatch: (id: number) => client.post<{ data: { matched: number } }>(`${STATEMENTS}/${id}/auto-match`, {}).then((r) => r.data.data.matched),
  match: (id: number, data: { bank_line_ids: number[]; book_line_ids: number[] }) =>
    client.post<{ data: Reconciliation }>(`${STATEMENTS}/${id}/matches`, data).then(statement),
  unmatch: (matchId: number) => client.delete<{ data: Reconciliation }>(`/accounting/bank-matches/${matchId}`).then(statement),
  createVoucher: (id: number, data: BankVoucherPayload) =>
    client.post<{ data: Voucher }>(`${STATEMENTS}/${id}/vouchers`, data).then((r) => r.data.data),
  setStatus: (id: number, action: 'close' | 'reopen') =>
    client.post<{ data: Reconciliation }>(`${STATEMENTS}/${id}/${action}`, {}).then(statement),
};
