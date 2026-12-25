'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { crmApi, type FollowUp, type Lead, type Opportunity } from '../api/crm';
import type { Filters } from '../api/list';
import { useList, useOptions } from './useList';

export const useLeads = (filters: Filters) => useList<Lead>('crm', '/crm/leads', filters);
export const useLeadOptions = () => useOptions<Lead>('crm', '/crm/leads');
export const useLead = (id: number) => useQuery({ queryKey: ['crm', 'lead', id], queryFn: () => crmApi.lead(id), enabled: !!id });
export const useOpportunities = (filters: Filters) => useList<Opportunity>('crm', '/crm/opportunities', filters);
export const useOpportunity = (id: number) =>
  useQuery({ queryKey: ['crm', 'opportunity', id], queryFn: () => crmApi.opportunity(id), enabled: !!id });
export const useFollowUps = (filters: Filters) => useList<FollowUp>('crm', '/crm/follow-ups', filters);
export const useCrmSummary = (assignedTo?: string) =>
  useQuery({ queryKey: ['crm', 'summary', assignedTo], queryFn: () => crmApi.summary(assignedTo) });
/** Who a lead, an opportunity or a follow-up can be given to. */
export const useCrmUsers = () => useQuery({ queryKey: ['crm-users'], queryFn: crmApi.users });

/** A change to one of them can show on the others, on the alerts and, when a lead is converted, in the customers. */
function useCrmMutation<Data, Result>(mutationFn: (data: Data) => Promise<Result>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => { ['crm', 'customers', 'notifications'].forEach((key) => qc.invalidateQueries({ queryKey: [key] })); },
  });
}

export const useSaveLead = () => useCrmMutation(crmApi.saveLead);
export const useRemoveLead = () => useCrmMutation(crmApi.removeLead);
export const useLeadStatus = () => useCrmMutation(crmApi.leadStatus);
export const useConvertLead = () => useCrmMutation(crmApi.convertLead);
export const useSaveOpportunity = () => useCrmMutation(crmApi.saveOpportunity);
export const useRemoveOpportunity = () => useCrmMutation(crmApi.removeOpportunity);
export const useStage = () => useCrmMutation(crmApi.stage);
export const useAddFollowUp = () => useCrmMutation(crmApi.addFollowUp);
export const useUpdateFollowUp = () => useCrmMutation(crmApi.updateFollowUp);
export const useRemoveFollowUp = () => useCrmMutation(crmApi.removeFollowUp);
export const useFinishFollowUp = () => useCrmMutation(crmApi.finishFollowUp);
