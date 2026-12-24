'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { vouchersApi, type AllocationInput, type PartyType, type Period, type VoucherPayload } from '../api/vouchers';

export function useVouchers(filters: object) {
  return useQuery({
    queryKey: ['vouchers', filters],
    queryFn: () => vouchersApi.list(filters),
    placeholderData: keepPreviousData,
  });
}

export function useVoucher(id: number) {
  return useQuery({ queryKey: ['vouchers', id], queryFn: () => vouchersApi.get(id), enabled: !!id });
}

export function useParties(type: PartyType | null) {
  return useQuery({
    queryKey: ['voucher-parties', type],
    queryFn: () => vouchersApi.parties(type!),
    enabled: !!type,
  });
}

export function useOpenDocuments(type: PartyType | null, partyId: number) {
  return useQuery({
    queryKey: ['open-documents', type, partyId],
    queryFn: () => vouchersApi.openDocuments(type!, partyId),
    enabled: !!partyId && (type === 'customer' || type === 'vendor'),
  });
}

export function useLedger(accountId: number, period: Period) {
  return useQuery({
    queryKey: ['ledger', accountId, period],
    queryFn: () => vouchersApi.ledger(accountId, period),
    enabled: !!accountId,
  });
}

export function useStatement(type: 'customer' | 'vendor', id: number, period: Period) {
  return useQuery({
    queryKey: ['statement', type, id, period],
    queryFn: () => vouchersApi.statement(type, id, period),
    enabled: !!id,
  });
}

/** A voucher changes invoices, bills, balances, entries and reports, so everything is refetched. */
function useVoucherMutation<T>(mutationFn: (data: T) => ReturnType<typeof vouchersApi.get>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => { qc.invalidateQueries(); } });
}

export const useCreateVoucher = () => useVoucherMutation((data: VoucherPayload) => vouchersApi.create(data));

export const useCancelVoucher = () => useVoucherMutation((id: number) => vouchersApi.cancel(id));

export const useAllocateVoucher = () =>
  useVoucherMutation(({ id, ...data }: { id: number; date: string; allocations: AllocationInput[] }) =>
    vouchersApi.allocate(id, data));
