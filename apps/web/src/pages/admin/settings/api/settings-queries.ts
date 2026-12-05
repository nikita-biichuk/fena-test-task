import { queryOptions } from '@tanstack/react-query';
import { adminSettingsResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

export const settingsKeys = {
  all: ['admin', 'settings'] as const,
};

export const settingsQueries = {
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
