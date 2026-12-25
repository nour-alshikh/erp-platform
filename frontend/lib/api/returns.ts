import client from './client';
import type { AllocationInput, OpenDocument, Voucher, VoucherMethod } from './vouchers';

/** sales: a customer returned goods (credit note). purchasing: goods sent back to a vendor (debit note). */
export type ReturnModule = 'sales' | 'purchasing';

export interface ReturnNote {
  id: number;
  type: 'credit' | 'debit';
  number: string;
  date: string;
  cancelled_on: string | null;
  party: { id: number; name: string } | null;
  document_number: string | null;
  /** Those of the invoice or bill. */
  currency: string | null;
  exchange_rate: number;
  base_total: number;     // cents, in the company's currency
  tax: number;            // cents, part of the total
  total: number;          // cents
  /** Taken off the invoice or bill itself. */
  applied_amount: number; // cents
  /** Credit not used or paid back yet. */
  remaining: number;      // cents
  notes: string | null;
  journal_entry_id: number | null;
  /** Only when one note is loaded. */
  warehouse?: { id: number; name: string } | null;
  lines?: { id: number; product: { id: number; name: string } | null; qty: number; total: number }[];
  allocations?: { id: number; number: string | null; amount: number }[];
  refunds?: { voucher_id: number; number: string; date: string; amount: number }[];
  company?: Voucher['company'];
}

export interface SalesReturnPayload {
  invoice_id: number;
  warehouse_id: number;
  date: string;
  notes?: string;
  lines: { invoice_line_id: number; qty: number }[];
}

export interface PurchaseReturnPayload {
  grn_id: number;
  date: string;
  notes?: string;
  lines: { grn_line_id: number; qty: number }[];
}

export interface RefundPayload {
  date: string;
  amount: number; // cents
  /** Of a return in another currency, on the day it was paid back. */
  exchange_rate?: number;
  method: VoucherMethod;
  reference?: string;
}

export const returnsApi = {
  get: (module: ReturnModule, id: number) =>
    client.get<{ data: ReturnNote }>(`/${module}/returns/${id}`).then((r) => r.data.data),
  create: (module: ReturnModule, data: SalesReturnPayload | PurchaseReturnPayload) =>
    client.post<{ data: ReturnNote }>(`/${module}/returns`, data).then((r) => r.data.data),
  openDocuments: (module: ReturnModule, id: number) =>
    client.get<{ data: OpenDocument[] }>(`/${module}/returns/${id}/open-documents`).then((r) => r.data.data),
  allocate: (module: ReturnModule, id: number, data: { date: string; allocations: AllocationInput[] }) =>
    client.post<{ data: ReturnNote }>(`/${module}/returns/${id}/allocate`, data).then((r) => r.data.data),
  refund: (module: ReturnModule, id: number, data: RefundPayload) =>
    client.post<{ data: Voucher }>(`/${module}/returns/${id}/refund`, data).then((r) => r.data.data),
  cancel: (module: ReturnModule, id: number) =>
    client.post<{ data: ReturnNote }>(`/${module}/returns/${id}/cancel`, {}).then((r) => r.data.data),
};
