'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { assetsApi, type DepreciationRun, type FixedAsset } from '../api/assets';
import type { Filters } from '../api/list';
import { useList } from './useList';

export const useAssets = (filters: Filters) => useList<FixedAsset>('assets', '/assets/fixed-assets', filters);
export const useDepreciationRuns = (filters: Filters) => useList<DepreciationRun>('assets', '/assets/depreciation', filters);
export const useAsset = (id: number) => useQuery({ queryKey: ['assets', id], queryFn: () => assetsApi.get(id), enabled: !!id });
export const useAssetSummary = () => useQuery({ queryKey: ['assets', 'summary'], queryFn: assetsApi.summary });

/** Every change posts an entry, so balances and reports are refetched too. */
function useAssetMutation<Data, Result>(mutationFn: (data: Data) => Promise<Result>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => { qc.invalidateQueries(); } });
}

export const useCreateAsset = () => useAssetMutation(assetsApi.create);
export const useUpdateAsset = () => useAssetMutation(assetsApi.update);
export const useDisposeAsset = () => useAssetMutation(assetsApi.dispose);
export const useUndoDisposal = () => useAssetMutation(assetsApi.undoDisposal);
export const useCancelAsset = () => useAssetMutation(assetsApi.cancel);
export const useDepreciate = () => useAssetMutation(assetsApi.depreciate);
export const useUndoRun = () => useAssetMutation(assetsApi.undoRun);
