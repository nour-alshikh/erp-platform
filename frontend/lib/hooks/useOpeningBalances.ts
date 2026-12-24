'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { openingApi } from '../api/opening';

export const useOpeningStatus = () => useQuery({ queryKey: ['opening-status'], queryFn: openingApi.status });

/** Always fetched again, because customers or products are often added just before filling the form. */
export const useOpeningChoices = (enabled: boolean) =>
  useQuery({ queryKey: ['opening-choices'], queryFn: openingApi.choices, enabled, staleTime: 0 });

/** Creates invoices, bills, stock and an entry, so everything is refetched. */
export function useSaveOpeningBalances() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: openingApi.save, onSuccess: () => { qc.invalidateQueries(); } });
}
