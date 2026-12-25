'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { reportsApi, type SalesGroup } from '../api/reports';

export function useTrialBalance(from: string, to: string) {
  return useQuery({
    queryKey: ['trialBalance', from, to],
    queryFn:  () => reportsApi.trialBalance({ from, to }).then((r) => r.data.data),
    enabled:  !!from && !!to,
  });
}

/** `branch`: an id, 'none' for what has no branch, or '' for the whole company. */
export function useIncomeStatement(from: string, to: string, branch = '') {
  return useQuery({
    queryKey: ['incomeStatement', from, to, branch],
    queryFn:  () => reportsApi.incomeStatement({ from, to, branch_id: branch || undefined }).then((r) => r.data.data),
    enabled:  !!from && !!to,
  });
}

export function useSalesReport(group: SalesGroup, from: string, to: string) {
  return useQuery({
    queryKey: ['salesReport', group, from, to],
    queryFn:  () => reportsApi.sales({ group, from, to }),
    enabled:  !!from && !!to,
    placeholderData: keepPreviousData,
  });
}

export function useVatReturn(from: string, to: string) {
  return useQuery({
    queryKey: ['vatReturn', from, to],
    queryFn:  () => reportsApi.vatReturn({ from, to }),
    enabled:  !!from && !!to,
  });
}

export function useBalanceSheet(asOf: string) {
  return useQuery({
    queryKey: ['balanceSheet', asOf],
    queryFn:  () => reportsApi.balanceSheet({ as_of: asOf }).then((r) => r.data.data),
    enabled:  !!asOf,
  });
}

export function useArAging() {
  return useQuery({
    queryKey: ['arAging'],
    queryFn:  () => reportsApi.arAging().then((r) => r.data.data),
  });
}

export function useApAging() {
  return useQuery({
    queryKey: ['apAging'],
    queryFn:  () => reportsApi.apAging().then((r) => r.data.data),
  });
}
