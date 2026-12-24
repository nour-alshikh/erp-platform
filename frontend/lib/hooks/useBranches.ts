'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsApi, type BranchPayload } from '../api/settings';

export const useBranches = () =>
  useQuery({ queryKey: ['branches'], queryFn: settingsApi.branches, staleTime: 5 * 60 * 1000 });

function useBranchMutation<T>(mutationFn: (data: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    // Warehouses and employees show the name of their branch.
    onSuccess: () => { ['branches', 'warehouses', 'employees'].forEach((key) => qc.invalidateQueries({ queryKey: [key] })); },
  });
}

export const useSaveBranch = () =>
  useBranchMutation(({ id, data }: { id: number | null; data: BranchPayload }) => settingsApi.saveBranch(id, data));
export const useDeleteBranch = () => useBranchMutation(settingsApi.deleteBranch);
