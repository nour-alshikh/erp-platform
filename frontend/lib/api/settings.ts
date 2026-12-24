import client from './client';
import type { AuthUser } from '../types/auth';

export interface UserPayload {
  name: string;
  email: string;
  /** Left out when editing to keep the current one. */
  password?: string;
  is_active: boolean;
  roles: string[];
}

export interface Role {
  id: number;
  name: string;
  permissions: string[];
  users_count: number;
  is_locked: boolean;
}

export type RolePayload = Pick<Role, 'name' | 'permissions'>;

export type RoleAction = 'view' | 'create' | 'edit' | 'delete';

/** One row of the permissions table. */
export interface PermissionModule {
  label: string;
  actions: Partial<Record<RoleAction, string>>;
  extra: { name: string; label: string }[];
}

export interface CompanyPayload {
  name: string;
  address: string | null;
  tax_number: string | null;
  currency: string;
  /** VAT %, for products without a rate of their own. */
  tax_rate: number;
  fiscal_year_start_month: number;
}

export interface Company extends CompanyPayload {
  id: number;
  /** First day of the current financial year. */
  fiscal_year_start: string;
  /** Data URI */
  logo: string | null;
}

/** A row of the companies screen. */
export interface CompanySummary {
  id: number;
  name: string;
  currency: string;
  is_active: boolean;
  is_current: boolean;
  users_count: number;
}

export interface BranchPayload {
  name: string;
  address: string | null;
  phone: string | null;
}

export interface Branch extends BranchPayload {
  id: number;
  warehouses_count: number;
  employees_count: number;
}

export interface PasswordPayload {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export const settingsApi = {
  users: () => client.get<{ data: AuthUser[] }>('/auth/users').then((r) => r.data.data),
  saveUser: (id: number | null, data: UserPayload) =>
    (id ? client.put(`/auth/users/${id}`, data) : client.post('/auth/users', data)),
  deleteUser: (id: number) => client.delete(`/auth/users/${id}`),
  /** Users of the other companies you manage, who are not in this one. */
  availableUsers: () => client.get<{ data: Pick<AuthUser, 'id' | 'name' | 'email'>[] }>('/auth/users/available').then((r) => r.data.data),
  joinUser: ({ id, roles }: { id: number; roles: string[] }) => client.post(`/auth/users/${id}/join`, { roles }),

  roles: () => client.get<{ data: Role[] }>('/auth/roles').then((r) => r.data.data),
  permissions: () => client.get<{ data: PermissionModule[] }>('/auth/permissions').then((r) => r.data.data),
  saveRole: (id: number | null, data: RolePayload) =>
    (id ? client.put(`/auth/roles/${id}`, data) : client.post('/auth/roles', data)),
  deleteRole: (id: number) => client.delete(`/auth/roles/${id}`),

  changePassword: (data: PasswordPayload) => client.put('/auth/password', data),

  company: () => client.get<{ data: Company }>('/settings/company').then((r) => r.data.data),
  updateCompany: (data: CompanyPayload) => client.put('/settings/company', data),
  uploadLogo: (file: File) => {
    const form = new FormData();
    form.append('logo', file);
    // The client sends JSON by default, which would turn the file into text.
    return client.post('/settings/company/logo', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  removeLogo: () => client.delete('/settings/company/logo'),

  companies: () => client.get<{ data: CompanySummary[] }>('/settings/companies').then((r) => r.data.data),
  createCompany: (data: CompanyPayload) => client.post('/settings/companies', data),
  setCompanyStatus: ({ id, active }: { id: number; active: boolean }) => client.put(`/settings/companies/${id}/status`, { is_active: active }),

  branches: () => client.get<{ data: Branch[] }>('/settings/branches').then((r) => r.data.data),
  saveBranch: (id: number | null, data: BranchPayload) =>
    (id ? client.put(`/settings/branches/${id}`, data) : client.post('/settings/branches', data)),
  deleteBranch: (id: number) => client.delete(`/settings/branches/${id}`),
};

export interface ActivityChange {
  field: string;
  /** The values are cents. */
  money: boolean;
  old: string | number | boolean | string[] | null;
  new: string | number | boolean | string[] | null;
}

export interface ActivityEntry {
  id: number;
  event: 'created' | 'updated' | 'confirmed' | 'cancelled' | 'deleted';
  subject_type: string;
  subject_id: number;
  /** What users call the record, such as its number or name. */
  label: string;
  /** Null for what the system did by itself. */
  user: { id: number; name: string } | null;
  created_at: string;
  changes: ActivityChange[];
}
