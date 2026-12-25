'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { currenciesApi, type CurrencyPayload } from '../api/currencies';

export const useCurrencies = () =>
  useQuery({ queryKey: ['currencies'], queryFn: currenciesApi.list, staleTime: 5 * 60 * 1000 });

function useCurrencyMutation<T>(mutationFn: (data: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries({ queryKey: ['currencies'] }) });
}

export const useSaveCurrency = () =>
  useCurrencyMutation(({ id, data }: { id: number | null; data: CurrencyPayload }) => currenciesApi.save(id, data));
export const useDeleteCurrency = () => useCurrencyMutation(currenciesApi.delete);

/** Today's rate of a currency as typed in a field: '1' for the company's own, '' when it is not in the list any more. */
export function useRateOf(): (code: string | null | undefined) => string {
  const { data } = useCurrencies();
  return (code) => (code ? String(data?.find((c) => c.code === code)?.exchange_rate ?? '') : '1');
}
