import client from './client';
import type { LoginCredentials, SessionUser } from '../types/auth';

export const authApi = {
  login: (credentials: LoginCredentials) =>
    client.post<{ data: { token: string; user: SessionUser } }>('/auth/login', credentials),

  logout: () => client.post('/auth/logout'),

  me: () => client.get<{ data: SessionUser }>('/auth/me'),

  switchCompany: (company_id: number) => client.put<{ data: SessionUser }>('/auth/company', { company_id }),
};
