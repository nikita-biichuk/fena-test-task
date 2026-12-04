import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminSettingsResponseSchema, type UpdateSettingsRequest } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

const settingsKey = ['admin', 'settings'] as const;

/** Reads of the settings page. */
export const settingsQueries = {
  /** Every setting's value and when it was last changed. */
  get: () =>
    queryOptions({
      queryKey: settingsKey,
      queryFn: ({ signal }) =>
        apiRequest('/admin/settings', {
          signal,
          parse: (data) => adminSettingsResponseSchema.parse(data),
        }),
    }),
};

/** Saves the changed settings together (all or nothing) and shows what the server stored. */
export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateSettingsRequest) =>
      apiRequest('/admin/settings', {
        method: 'PATCH',
        body: changes,
        parse: (data) => adminSettingsResponseSchema.parse(data),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsKey, saved);
      // A new audit row exists now.
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}
