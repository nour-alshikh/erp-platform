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
}

export interface TransactionPaymentInput {
  method: 'cash' | 'card';
  amount: number;
}

export interface CreateTransactionPayload {
  pos_session_id: number;
  lines: TransactionLineInput[];
  payments: TransactionPaymentInput[];
}

/** A past sale with what was already returned from it. */
export interface PosReceipt {
  id: number;
  transaction_number: string;
  date: string;
  total: number; // cents
  status: 'completed' | 'voided';
  lines: { id: number; product: { id: number; name: string } | null; qty: number; returned_qty: number; total: number }[];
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
  method: 'cash' | 'card';
  total: number; // cents
  lines: { id: number; product: { id: number; name: string } | null; qty: number; total: number }[];
}

export const posApi = {
  getSessions:   () => client.get('/pos/sessions'),
  getCurrentSession: () => client.get('/pos/sessions/current'),
  openSession:   (data: OpenSessionPayload) => client.post('/pos/sessions/open', data),
  closeSession:  (id: number, data: CloseSessionPayload) =>
    client.post(`/pos/sessions/${id}/close`, data),

  getTransactions:  (sessionId: number) =>
    client.get('/pos/transactions', { params: { session_id: sessionId } }),
  getTransaction:   (id: number) => client.get(`/pos/transactions/${id}`),
  createTransaction: (data: CreateTransactionPayload) =>
    client.post('/pos/transactions', data),
  voidTransaction:  (id: number) => client.post(`/pos/transactions/${id}/void`, {}),

  findReceipt:  (number: string) =>
    client.get<{ data: PosReceipt }>(`/pos/receipts/${encodeURIComponent(number)}`).then((r) => r.data.data),
  getReturns:   (sessionId: number) =>
    client.get<{ data: PosReturn[] }>('/pos/returns', { params: { session_id: sessionId } }).then((r) => r.data.data),
  createReturn: (data: PosReturnPayload) => client.post<{ data: PosReturn }>('/pos/returns', data).then((r) => r.data.data),
};
