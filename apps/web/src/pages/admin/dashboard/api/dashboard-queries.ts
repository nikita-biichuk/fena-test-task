import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { dashboardResponseSchema, type DashboardRange } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

/** How often the dashboard reads its numbers again while the page is open. */
const REFETCH_MS = 30_000;

/** Query keys of the admin dashboard. */
export const dashboardKeys = {
  all: ['admin', 'dashboard'] as const,
  range: (range: DashboardRange) => [...dashboardKeys.all, range] as const,
};

/** Reads of the admin dashboard. */
export const dashboardQueries = {
  /** The numbers for a window: the last 7 days, the last 30 days or all time. */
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
