'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Filters } from '../api/list';
import { settingsApi, type ActivityEntry, type CompanyPayload, type RolePayload, type UserPayload } from '../api/settings';
import { useList } from './useList';

export const useActivity = (filters: Filters) => useList<ActivityEntry>('activity', '/settings/activity', filters);

export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: settingsApi.users });

export const useRoles = () => useQuery({ queryKey: ['roles'], queryFn: settingsApi.roles });

export const usePermissionModules = () =>
  useQuery({ queryKey: ['permission-modules'], queryFn: settingsApi.permissions, staleTime: Infinity });

export const useCompany = () =>
  useQuery({ queryKey: ['company'], queryFn: settingsApi.company, staleTime: 5 * 60 * 1000 });

function useSettingsMutation<T>(mutationFn: (data: T) => Promise<unknown>, keys: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => { keys.forEach((key) => qc.invalidateQueries({ queryKey: [key] })); },
  });
}

// Users and roles show counts and names from each other.
const ACCESS = ['users', 'roles'];

export const useSaveUser = () =>
  useSettingsMutation(({ id, data }: { id: number | null; data: UserPayload }) => settingsApi.saveUser(id, data), ACCESS);
export const useDeleteUser = () => useSettingsMutation(settingsApi.deleteUser, ACCESS);

export const useSaveRole = () =>
  useSettingsMutation(({ id, data }: { id: number | null; data: RolePayload }) => settingsApi.saveRole(id, data), ACCESS);
export const useDeleteRole = () => useSettingsMutation(settingsApi.deleteRole, ACCESS);

export const useChangePassword = () => useSettingsMutation(settingsApi.changePassword, []);

export const useUpdateCompany = () =>
  useSettingsMutation((data: CompanyPayload) => settingsApi.updateCompany(data), ['company', 'vouchers', 'products']);
export const useUploadLogo = () => useSettingsMutation(settingsApi.uploadLogo, ['company', 'vouchers']);
export const useRemoveLogo = () => useSettingsMutation(() => settingsApi.removeLogo(), ['company', 'vouchers']);
