import client from './client';

export interface Named { id: number; name: string }

export const LEAD_SOURCES = ['phone', 'walk_in', 'website', 'social_media', 'referral', 'exhibition', 'other'] as const;
export const OPEN_STAGES = ['new', 'qualified', 'proposal', 'negotiation'] as const;
export const FOLLOW_UP_TYPES = ['call', 'meeting', 'message', 'email', 'other'] as const;

export type LeadStatus = 'new' | 'contacted' | 'converted' | 'lost';
export type Stage = (typeof OPEN_STAGES)[number] | 'won' | 'lost';
export type FollowUpType = (typeof FOLLOW_UP_TYPES)[number];

export interface FollowUp {
  id: number;
  type: FollowUpType;
  due_on: string;
  notes: string | null;
  /** Null while it is still to be done. */
  done_on: string | null;
  result: string | null;
  assigned_to: Named | null;
  lead: (Named & { company_name: string | null; phone: string | null }) | null;
  opportunity: { id: number; title: string; party: string; phone: string | null } | null;
}

export interface Opportunity {
  id: number;
  title: string;
  /** The customer, or the lead while it is not one yet. */
  party: string;
  lead: Named | null;
  customer: Named | null;
  amount: number;
  stage: Stage;
  expected_on: string | null;
  closed_on: string | null;
  lost_reason: string | null;
  notes: string | null;
  assigned_to: Named | null;
  /** These two only when one opportunity is asked for. */
  quotations?: { id: number; date: string; status: string; total: number; currency: string | null; order_id: number | null }[];
  follow_ups?: FollowUp[];
}

export interface Lead {
  id: number;
  name: string;
  company_name: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  notes: string | null;
  status: LeadStatus;
  assigned_to: Named | null;
  customer: Named | null;
  created_on: string;
  /** These two only when one lead is asked for. */
  opportunities?: Opportunity[];
  follow_ups?: FollowUp[];
}

/** Won and lost are of this month only. */
export interface CrmSummary { stages: { stage: Stage; count: number; amount: number }[]; open_count: number; open_amount: number }

export type LeadPayload = Partial<Pick<Lead, 'company_name' | 'phone' | 'email' | 'source' | 'notes'>> & { name: string; assigned_to: number | null };
export interface OpportunityPayload {
  title: string;
  amount: number;
  expected_on: string | null;
  notes: string | null;
  assigned_to: number | null;
  /** One of them, and only for a new one. */
  lead_id?: number;
  customer_id?: number;
}
export interface FollowUpPayload { type: FollowUpType; due_on: string; notes: string | null; assigned_to?: number | null }
/** What a follow-up is about. */
export type FollowUpSubject = { lead_id: number } | { opportunity_id: number };
/** `is_done`: it already happened, and is only written down. */
export type NewFollowUp = FollowUpPayload & FollowUpSubject & { is_done?: boolean; result?: string | null };

const save = <T>(url: string, id: number | undefined, data: unknown) =>
  (id ? client.put<{ data: T }>(`${url}/${id}`, data) : client.post<{ data: T }>(url, data)).then((r) => r.data.data);
const post = <T>(url: string, data: unknown) => client.post<{ data: T }>(url, data).then((r) => r.data.data);

export const crmApi = {
  users: () => client.get<{ data: Named[] }>('/crm/users').then((r) => r.data.data),
  summary: (assigned_to?: string) => client.get<{ data: CrmSummary }>('/crm/summary', { params: { assigned_to } }).then((r) => r.data.data),

  lead: (id: number) => client.get<{ data: Lead }>(`/crm/leads/${id}`).then((r) => r.data.data),
  saveLead: ({ id, data }: { id?: number; data: LeadPayload }) => save<Lead>('/crm/leads', id, data),
  removeLead: (id: number) => client.delete(`/crm/leads/${id}`),
  leadStatus: ({ id, status }: { id: number; status: LeadStatus }) => post<Lead>(`/crm/leads/${id}/status`, { status }),
  /** Without a customer, a new one is added. */
  convertLead: ({ id, customer_id }: { id: number; customer_id?: number }) => post<Lead>(`/crm/leads/${id}/convert`, { customer_id }),

  opportunity: (id: number) => client.get<{ data: Opportunity }>(`/crm/opportunities/${id}`).then((r) => r.data.data),
  saveOpportunity: ({ id, data }: { id?: number; data: OpportunityPayload }) => save<Opportunity>('/crm/opportunities', id, data),
  removeOpportunity: (id: number) => client.delete(`/crm/opportunities/${id}`),
  stage: ({ id, ...data }: { id: number; stage: Stage; lost_reason?: string }) => post<Opportunity>(`/crm/opportunities/${id}/stage`, data),

  addFollowUp: (data: NewFollowUp) => post<FollowUp>('/crm/follow-ups', data),
  updateFollowUp: ({ id, data }: { id: number; data: FollowUpPayload }) => save<FollowUp>('/crm/follow-ups', id, data),
  removeFollowUp: (id: number) => client.delete(`/crm/follow-ups/${id}`),
  finishFollowUp: ({ id, ...data }: { id: number; result: string | null; next: Omit<FollowUpPayload, 'assigned_to'> | null }) =>
    post<FollowUp>(`/crm/follow-ups/${id}/done`, data),
};
