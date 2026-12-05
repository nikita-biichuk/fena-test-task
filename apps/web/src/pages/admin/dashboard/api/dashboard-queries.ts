import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { dashboardResponseSchema, type DashboardRange } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

const REFETCH_MS = 30_000;

const dashboardKeys = {
  all: ['admin', 'dashboard'] as const,
  range: (range: DashboardRange) => [...dashboardKeys.all, range] as const,
};

export const dashboardQueries = {
  get: (range: DashboardRange) =>
    queryOptions({
      queryKey: dashboardKeys.range(range),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/dashboard?range=${range}`, {
          signal,
          parse: (data) => dashboardResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
      refetchInterval: REFETCH_MS,
    }),
};
