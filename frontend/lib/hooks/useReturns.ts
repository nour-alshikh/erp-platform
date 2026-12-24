'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  returnsApi, type PurchaseReturnPayload, type RefundPayload, type ReturnModule, type SalesReturnPayload,
} from '../api/returns';
import type { AllocationInput } from '../api/vouchers';

export function useReturns(module: ReturnModule, page: number) {
  return useQuery({
    queryKey: ['returns', module, 'list', page],
    queryFn: () => returnsApi.list(module, page),
    placeholderData: keepPreviousData,
  });
}

export function useReturn(module: ReturnModule, id: number) {
  return useQuery({ queryKey: ['returns', module, id], queryFn: () => returnsApi.get(module, id), enabled: !!id });
}

export function useReturnOpenDocuments(module: ReturnModule, id: number) {
  return useQuery({
    queryKey: ['returns', module, id, 'open-documents'],
    queryFn: () => returnsApi.openDocuments(module, id),
    enabled: !!id,
  });
}

/** A return changes stock, documents, balances, entries and reports, so everything is refetched. */
function useReturnMutation<T, R>(mutationFn: (data: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => { qc.invalidateQueries(); } });
}

export const useCreateReturn = (module: ReturnModule) =>
  useReturnMutation((data: SalesReturnPayload | PurchaseReturnPayload) => returnsApi.create(module, data));

export const useAllocateReturn = (module: ReturnModule, id: number) =>
  useReturnMutation((data: { date: string; allocations: AllocationInput[] }) => returnsApi.allocate(module, id, data));

export const useRefundReturn = (module: ReturnModule, id: number) =>
  useReturnMutation((data: RefundPayload) => returnsApi.refund(module, id, data));
