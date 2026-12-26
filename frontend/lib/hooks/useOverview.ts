'use client';

import { useQuery } from '@tanstack/react-query';
import { overviewApi, type OverviewModule } from '../api/overview';

/** Any document can change it, so it is asked for again each time the page opens. */
export const useOverview = (module: OverviewModule) =>
  useQuery({ queryKey: ['overview', module], queryFn: () => overviewApi.get(module), staleTime: 0 });
