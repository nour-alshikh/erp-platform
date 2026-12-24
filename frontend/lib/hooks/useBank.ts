'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bankApi, type BankAccountPayload, type BankVoucherPayload, type ImportPayload } from '../api/bank';

export const useBankAccounts = () => useQuery({ queryKey: ['bank', 'accounts'], queryFn: bankApi.accounts });

export const useBankAccount = (id: number) =>
  useQuery({ queryKey: ['bank', 'accounts', id], queryFn: () => bankApi.account(id), enabled: !!id });

export const useReconciliation = (id: number) =>
  useQuery({ queryKey: ['bank', 'statements', id], queryFn: () => bankApi.statement(id), enabled: !!id });

/** `everything` is for changes to accounts and entries, which other screens show too. */
function useBankMutation<Data, Result>(mutationFn: (data: Data) => Promise<Result>, everything = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => { qc.invalidateQueries(everything ? {} : { queryKey: ['bank'] }); },
  });
}

export const useSaveBankAccount = () =>
  useBankMutation(({ id, data }: { id: number | null; data: BankAccountPayload }) => bankApi.saveAccount(id, data), true);

export const usePreviewStatement = () => useMutation({ mutationFn: (file: File) => bankApi.preview(file) });

export const useImportStatement = () => useBankMutation((data: ImportPayload) => bankApi.import(data));

/** The deleted statement is still on screen, so only the lists are refetched. */
export function useDeleteStatement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => bankApi.deleteStatement(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank', 'accounts'] }); },
  });
}

export const useAutoMatch = () => useBankMutation((id: number) => bankApi.autoMatch(id));

export const useMatchLines = () =>
  useBankMutation(({ id, ...lines }: { id: number; bank_line_ids: number[]; book_line_ids: number[] }) => bankApi.match(id, lines));

export const useUnmatch = () => useBankMutation((matchId: number) => bankApi.unmatch(matchId));

export const useCreateBankVoucher = () =>
  useBankMutation(({ id, ...data }: BankVoucherPayload & { id: number }) => bankApi.createVoucher(id, data), true);

export const useSetStatementStatus = () =>
  useBankMutation(({ id, action }: { id: number; action: 'close' | 'reopen' }) => bankApi.setStatus(id, action));
