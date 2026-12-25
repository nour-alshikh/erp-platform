'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Filters } from '../api/list';
import { useList } from './useList';
import {
  posApi,
  type OpenSessionPayload,
  type CloseSessionPayload,
  type CreateTransactionPayload,
  type PosReturnPayload,
} from '../api/pos';

export const usePosSessions = (filters: Filters) => useList('posSessions', '/pos/sessions', filters);

export function useCurrentSession() {
  return useQuery({
    queryKey: ['currentPosSession'],
    queryFn: () => posApi.getCurrentSession().then((r) => r.data.data),
    retry: false,
  });
}

export function useOpenSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: OpenSessionPayload) =>
      posApi.openSession(data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posSessions'] });
      qc.invalidateQueries({ queryKey: ['currentPosSession'] });
    },
  });
}

export function useCloseSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: CloseSessionPayload }) =>
      posApi.closeSession(id, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posSessions'] });
      qc.invalidateQueries({ queryKey: ['currentPosSession'] });
    },
  });
}

export function usePosTransactions(sessionId: number) {
  return useQuery({
    queryKey: ['posTransactions', sessionId],
    queryFn: () => posApi.getTransactions(sessionId).then((r) => r.data.data),
    enabled: !!sessionId,
  });
}

export const usePosSale = (id: number) =>
  useQuery({ queryKey: ['posSale', id], queryFn: () => posApi.getTransaction(id), enabled: !!id });

export const usePosSessionReport = (id: number) =>
  useQuery({ queryKey: ['posSessionReport', id], queryFn: () => posApi.getSessionReport(id), enabled: !!id, staleTime: 0 });

export function useCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTransactionPayload) =>
      posApi.createTransaction(data).then((r) => r.data.data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['posTransactions', vars.pos_session_id] });
      qc.invalidateQueries({ queryKey: ['currentPosSession'] });
      qc.invalidateQueries({ queryKey: ['stockLevels'] });
    },
  });
}

export function useVoidTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => posApi.voidTransaction(id).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posTransactions'] });
      qc.invalidateQueries({ queryKey: ['stockLevels'] });
      qc.invalidateQueries({ queryKey: ['currentPosSession'] });
      qc.invalidateQueries({ queryKey: ['posSessions'] });
    },
  });
}

export function usePosReturns(sessionId: number) {
  return useQuery({
    queryKey: ['posReturns', sessionId],
    queryFn: () => posApi.getReturns(sessionId),
    enabled: !!sessionId,
  });
}

export function useFindReceipt() {
  return useMutation({ mutationFn: (number: string) => posApi.findReceipt(number) });
}

export function useCancelPosReturn() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: posApi.cancelReturn, onSuccess: () => { qc.invalidateQueries(); } });
}

export function useCreatePosReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PosReturnPayload) => posApi.createReturn(data),
    onSuccess: () => { qc.invalidateQueries(); },
  });
}
