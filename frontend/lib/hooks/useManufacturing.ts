'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Filters } from '../api/list';
import { manufacturingApi, type Bom, type ManufacturingOrder } from '../api/manufacturing';
import { useList, useOptions } from './useList';

export const useBoms = (filters: Filters) => useList<Bom>('manufacturing', '/manufacturing/boms', filters);
export const useBomOptions = () => useOptions<Bom>('manufacturing', '/manufacturing/boms');
export const useManufacturingOrders = (filters: Filters) => useList<ManufacturingOrder>('manufacturing', '/manufacturing/orders', filters);
/** What is in stock changes on other screens, so it is asked for again each time. */
export const useManufacturingOrder = (id: number) =>
  useQuery({ queryKey: ['manufacturing', 'order', id], queryFn: () => manufacturingApi.order(id), enabled: !!id, staleTime: 0 });

/** A finished order changes stock, balances and alerts, so everything is refetched. */
function useManufacturingMutation<Data, Result>(mutationFn: (data: Data) => Promise<Result>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => { qc.invalidateQueries(); } });
}

export const useSaveBom = () => useManufacturingMutation(manufacturingApi.saveBom);
export const useRemoveBom = () => useManufacturingMutation(manufacturingApi.removeBom);
export const useSaveManufacturingOrder = () => useManufacturingMutation(manufacturingApi.saveOrder);
export const useFinishOrder = () => useManufacturingMutation(manufacturingApi.finish);
export const useUndoOrder = () => useManufacturingMutation(manufacturingApi.undo);
export const useCancelOrder = () => useManufacturingMutation(manufacturingApi.cancel);
