'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Filters } from '../api/list';
import { useList, useOptions } from './useList';
import {
  purchasingApi,
  type VendorPayload,
  type PurchaseOrderPayload,
  type GrnPayload,
  type PaymentPayload,
} from '../api/purchasing';

export const useVendors = (filters: Filters) => useList('vendors', '/purchasing/vendors', filters);

export const useVendorOptions = () => useOptions('vendors', '/purchasing/vendors');

export function useVendor(id: number) {
  return useQuery({
    queryKey: ['vendors', id],
    queryFn: () => purchasingApi.getVendor(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function useCreateVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: VendorPayload) =>
      purchasingApi.createVendor(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendors'] }),
  });
}

export function useDeleteVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => purchasingApi.deleteVendor(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendors'] }),
  });
}

export const usePurchaseOrders = (filters: Filters) => useList('purchaseOrders', '/purchasing/purchase-orders', filters);

export const usePurchaseOrderOptions = (filters: Filters) => useOptions('purchaseOrders', '/purchasing/purchase-orders', filters);

export function usePurchaseOrder(id: number) {
  return useQuery({
    queryKey: ['purchaseOrders', id],
    queryFn: () => purchasingApi.getOrder(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function useCreatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PurchaseOrderPayload) =>
      purchasingApi.createOrder(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['purchaseOrders'] }),
  });
}

export function useDeletePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => purchasingApi.deleteOrder(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['purchaseOrders'] }),
  });
}

export function useSendPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => purchasingApi.sendOrder(id).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['purchaseOrders'] }),
  });
}

export const useGrns = (filters: Filters) => useList('grns', '/purchasing/grn', filters);

export function useGrn(id: number) {
  return useQuery({
    queryKey: ['grns', id],
    queryFn: () => purchasingApi.getGrn(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function useCreateGrn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: GrnPayload) =>
      purchasingApi.createGrn(data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['grns'] });
      qc.invalidateQueries({ queryKey: ['vendorBills'] });
    },
  });
}

export function useConfirmGrn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => purchasingApi.confirmGrn(id).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['grns'] });
      qc.invalidateQueries({ queryKey: ['vendorBills'] });
      qc.invalidateQueries({ queryKey: ['stockLevels'] });
      qc.invalidateQueries({ queryKey: ['vendors'] });
    },
  });
}

export const useVendorBills = (filters: Filters) => useList('vendorBills', '/purchasing/bills', filters);

export function useVendorBill(id: number) {
  return useQuery({
    queryKey: ['vendorBills', id],
    queryFn: () => purchasingApi.getBill(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function usePayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PaymentPayload) =>
      purchasingApi.payBill(data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendorBills'] });
      qc.invalidateQueries({ queryKey: ['vendors'] });
    },
  });
}

export function useUpdateVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<VendorPayload> }) =>
      purchasingApi.updateVendor(id, data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendors'] }),
  });
}
