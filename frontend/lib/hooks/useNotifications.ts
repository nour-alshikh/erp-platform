'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi, type AppNotification } from '../api/notifications';

const queryKey = ['notifications'];

export const useNotifications = () =>
  useQuery({ queryKey, queryFn: notificationsApi.list, refetchInterval: 60_000, staleTime: 0 });

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onMutate: (keys) => {
      qc.setQueryData<AppNotification[]>(queryKey, (all) => all?.map((n) => (keys.includes(n.key) ? { ...n, read: true } : n)));
    },
    onSettled: () => qc.invalidateQueries({ queryKey }),
  });
}
