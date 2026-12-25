'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Filters } from '../api/list';
import { useList, useOptions } from './useList';
import {
  salesApi,
  type StoreCustomerPayload,
  type StoreQuotationPayload,
  type StorePaymentPayload,
  type ConfirmInvoicePayload,
} from '../api/sales';

// ── Customers ────────────────────────────────────────────────────────────────

export const useCustomers = (filters: Filters) => useList('customers', '/sales/customers', filters);

export const useCustomerOptions = () => useOptions('customers', '/sales/customers');

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: StoreCustomerPayload) =>
      salesApi.createCustomer(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<StoreCustomerPayload> }) =>
      salesApi.updateCustomer(id, data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => salesApi.deleteCustomer(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });
}

// ── Quotations ───────────────────────────────────────────────────────────────

export const useQuotations = (filters: Filters) => useList('quotations', '/sales/quotations', filters);

export function useQuotation(id: number) {
  return useQuery({
    queryKey: ['quotations', id],
    queryFn: () => salesApi.getQuotation(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function useCreateQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: StoreQuotationPayload) =>
      salesApi.createQuotation(data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['quotations'] });
      qc.invalidateQueries({ queryKey: ['crm'] });
    },
  });
}

export function useConvertQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => salesApi.convertQuotation(id).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['quotations'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      // The opportunity it was written for is won.
      qc.invalidateQueries({ queryKey: ['crm'] });
    },
  });
}

// ── Orders ───────────────────────────────────────────────────────────────────

export const useOrders = (filters: Filters) => useList('orders', '/sales/orders', filters);

export function useConvertOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => salesApi.convertOrder(id).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
}

// ── Invoices ─────────────────────────────────────────────────────────────────

export const useInvoices = (filters: Filters) => useList('invoices', '/sales/invoices', filters);

export function useInvoice(id: number) {
  return useQuery({
    queryKey: ['invoices', id],
    queryFn: () => salesApi.getInvoice(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function useConfirmInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: ConfirmInvoicePayload }) =>
      salesApi.confirmInvoice(id, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['stockLevels'] });
    },
  });
}

export function useCancelInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, warehouseId }: { id: number; warehouseId?: number }) =>
      salesApi.cancelInvoice(id, { warehouse_id: warehouseId }).then((r) => r.data.data),
    onSuccess: () => { qc.invalidateQueries(); },
  });
}

// ── Payments ─────────────────────────────────────────────────────────────────

export function useCreatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: StorePaymentPayload) =>
      salesApi.createPayment(data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
    },
  });
}
