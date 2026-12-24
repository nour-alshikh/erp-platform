'use client';

import { createContext, useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../lib/api/auth';
import type { LoginCredentials, SessionUser } from '../lib/types/auth';

interface AuthContextType {
  user: SessionUser | null;
  loading: boolean;
  login: (creds: LoginCredentials) => Promise<SessionUser>;
  logout: () => Promise<void>;
  /** Opens the dashboard of another company. The page is loaded again, so nothing of the first one stays on screen. */
  switchCompany: (id: number) => Promise<void>;
  /** Reads the user again, after a change to their companies. */
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) { setLoading(false); return; }

    authApi.me()
      .then((res) => setUser(res.data.data))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  // All tabs share one login. When another tab changes the user or the company, a form left open here
  // would be saved in the wrong company, so this tab starts again.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'token' || e.key === 'company') window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (creds: LoginCredentials) => {
    const { data } = await authApi.login(creds);
    localStorage.setItem('token', data.data.token);
    queryClient.clear();
    setUser(data.data.user);
    return data.data.user;
  }, [queryClient]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    localStorage.removeItem('token');
    setUser(null);
    queryClient.clear(); // the next user must not see what this one loaded
  }, [queryClient]);

  const switchCompany = useCallback(async (id: number) => {
    await authApi.switchCompany(id);
    localStorage.setItem('company', `${id}:${Date.now()}`); // tells the other tabs
    window.location.assign('/dashboard');
  }, []);

  const refresh = useCallback(async () => {
    const { data } = await authApi.me();
    setUser(data.data);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, switchCompany, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}
