import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminSettingsResponseSchema, type UpdateSettingsRequest } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { settingsKeys } from './settings-queries';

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
      queryClient.setQueryData(settingsKeys.all, saved);
      // A new audit row exists now.
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
