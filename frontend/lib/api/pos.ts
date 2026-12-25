import client from './client';

export interface OpenSessionPayload {
  opening_float: number;
  warehouse_id: number;
}

export interface CloseSessionPayload {
  actual_cash: number;
}

export interface TransactionLineInput {
  product_id: number;
  qty: number;
  unit_price: number;
  /** Cents, on the whole line. */
  discount?: number;
}

export interface TransactionPaymentInput {
  method: 'cash' | 'card';
  amount: number;
}

export interface CreateTransactionPayload {
  pos_session_id: number;
  /** Cents, on the whole sale. */
  discount?: number;
  lines: TransactionLineInput[];
  payments: TransactionPaymentInput[];
}

/** A sale as printed on its receipt. Amounts in cents. */
export interface PosSale {
  id: number;
  transaction_number: string;
  date: string;
  cashier: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  status: 'completed' | 'voided';
  lines: { id: number; product: { name: string } | null; qty: number; unit_price: number }[];
  payments: { id: number; method: 'cash' | 'card'; amount: number }[];
}

/** Z-report of a session. Amounts in cents. */
export interface PosSessionReport {
  session: {
    id: number;
    status: 'open' | 'closed';
    opened_at: string;
    closed_at: string | null;
    opened_by: { name: string } | null;
    closed_by: { name: string } | null;
    warehouse: { name: string } | null;
    opening_float: number;
    expected_cash: number;
    actual_cash: number | null;
    variance: number | null;
  };
  /** Without voided sales. */
  sales: { count: number; subtotal: number; discount: number; tax: number; total: number };
  payments: { cash: number; card: number };
  voids: { count: number; total: number };
  returns: { count: number; tax: number; total: number; cash: number; card: number };
}

/** A past sale with what was already returned from it. */
export interface PosReceipt {
  id: number;
  transaction_number: string;
  date: string;
  total: number; // cents
  status: 'completed' | 'voided';
  lines: { id: number; product: { id: number; name: string } | null; qty: number; returned_qty: number; total: number; tax: number }[];
  payments: { method: 'cash' | 'card'; amount: number }[];
}

export interface PosReturnPayload {
  pos_transaction_id: number;
  method: 'cash' | 'card';
  lines: { pos_transaction_line_id: number; qty: number }[];
}

export interface PosReturn {
  id: number;
  return_number: string;
  transaction_number: string;
  date: string;
  cancelled_on: string | null;
  method: 'cash' | 'card';
  total: number; // cents
  lines: { id: number; product: { id: number; name: string } | null; qty: number; total: number }[];
}

export const posApi = {
  getCurrentSession: () => client.get('/pos/sessions/current'),
  openSession:   (data: OpenSessionPayload) => client.post('/pos/sessions/open', data),
  closeSession:  (id: number, data: CloseSessionPayload) =>
    client.post(`/pos/sessions/${id}/close`, data),

  getSessionReport: (id: number) =>
    client.get<{ data: PosSessionReport }>(`/pos/sessions/${id}/report`).then((r) => r.data.data),

  getTransactions:  (sessionId: number) =>
    client.get('/pos/transactions', { params: { session_id: sessionId } }),
  getTransaction:   (id: number) =>
    client.get<{ data: PosSale }>(`/pos/transactions/${id}`).then((r) => r.data.data),
  createTransaction: (data: CreateTransactionPayload) =>
    client.post('/pos/transactions', data),
  voidTransaction:  (id: number) => client.post(`/pos/transactions/${id}/void`, {}),

  findReceipt:  (number: string) =>
    client.get<{ data: PosReceipt }>(`/pos/receipts/${encodeURIComponent(number)}`).then((r) => r.data.data),
  getReturns:   (sessionId: number) =>
    client.get<{ data: PosReturn[] }>('/pos/returns', { params: { session_id: sessionId } }).then((r) => r.data.data),
  createReturn: (data: PosReturnPayload) => client.post<{ data: PosReturn }>('/pos/returns', data).then((r) => r.data.data),
  cancelReturn: (id: number) => client.post<{ data: PosReturn }>(`/pos/returns/${id}/cancel`, {}).then((r) => r.data.data),
};
