'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { budgetsApi, type BudgetReportQuery } from '../api/budgets';

export const useBudgets = () => useQuery({ queryKey: ['budgets'], queryFn: budgetsApi.list });
/** Not kept after the page closes: the form copies the amounts once, and must not start from old ones. */
export const useBudget = (id: number) => useQuery({ queryKey: ['budgets', id], queryFn: () => budgetsApi.get(id), enabled: !!id, gcTime: 0 });
export const useBudgetReport = (query: BudgetReportQuery) =>
  useQuery({ queryKey: ['budget-report', query], queryFn: () => budgetsApi.report(query), placeholderData: keepPreviousData });
export const useLastYear = () => useMutation({ mutationFn: budgetsApi.lastYear });

function useBudgetMutation<Data, Result>(mutationFn: (data: Data) => Promise<Result>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => { ['budgets', 'budget-report', 'notifications', 'activity'].forEach((key) => qc.invalidateQueries({ queryKey: [key] })); },
  });
}

export const useSaveBudget = () => useBudgetMutation(budgetsApi.save);
export const useDeleteBudget = () => useBudgetMutation(budgetsApi.remove);
