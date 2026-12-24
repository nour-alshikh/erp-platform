export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export interface Account {
  id: number;
  code: string;
  name: string;
  type: AccountType;
  parent_id: number | null;
  is_cash: boolean;
  is_active: boolean;
  children?: Account[];
}

export interface JournalLine {
  id: number;
  account_id: number;
  account?: Pick<Account, 'id' | 'code' | 'name' | 'type'>;
  debit: number;  // cents
  credit: number; // cents
  branch?: { id: number; name: string } | null;
  description?: string | null;
}

export interface JournalEntry {
  id: number;
  date: string;
  reference: string | null;
  description: string | null;
  type: 'manual' | 'sale' | 'purchase' | 'payment' | 'pos';
  status: 'draft' | 'posted';
  source: { type: string; id: number } | null;
  total_debit: number;
  total_credit: number;
  lines: JournalLine[];
}
