import { today } from '@/lib/utils/dates';
import client from './client';
import type { Filters } from './list';

export type DocumentType = 'invoice' | 'quotation' | 'purchase_order' | 'voucher' | 'payslip';

export interface DocumentPayload {
  type: DocumentType;
  /** For a payslip: the payroll run. */
  source_id: number;
  employee_id?: number;
}

export interface DocumentFile { id: number; status: 'pending' | 'ready' | 'failed'; name: string }

/** Errors of a file request arrive as a file too: reads the message out of it. */
async function withMessage(error: unknown): Promise<never> {
  const response = (error as { response?: { data?: unknown } }).response;
  if (response?.data instanceof Blob) {
    response.data = JSON.parse(await response.data.text().catch(() => '{}') || '{}');
  }
  throw error;
}

async function download(url: string, name: string, params?: object) {
  const { data } = await client.get<Blob>(url, { params, responseType: 'blob' }).catch(withMessage);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const file = (r: { data: { data: DocumentFile } }) => r.data.data;

export const filesApi = {
  /** `filters` are those of the list or report on screen; every page is exported. */
  export: (name: string, format: 'xlsx' | 'csv', filters: Filters) =>
    download(`/exports/${name}`, `${name}-${today()}.${format}`, { ...filters, page: undefined, format }),
  createDocument: (data: DocumentPayload) => client.post('/documents', data).then(file),
  getDocument: (id: number) => client.get(`/documents/${id}`).then(file),
  downloadDocument: (document: DocumentFile) => download(`/documents/${document.id}/download`, document.name),
};
