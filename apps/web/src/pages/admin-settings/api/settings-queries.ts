import { queryOptions } from '@tanstack/react-query';
import { adminSettingsResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

/** Query keys of the settings page. */
export const settingsKeys = {
  all: ['admin', 'settings'] as const,
};

/** Reads of the settings page. */
export const settingsQueries = {
  /** Every setting's value and when it was last changed. */
  get: () =>
    queryOptions({
      queryKey: settingsKeys.all,
      queryFn: ({ signal }) =>
        apiRequest('/admin/settings', {
          signal,
          parse: (data) => adminSettingsResponseSchema.parse(data),
        }),
    }),
};
