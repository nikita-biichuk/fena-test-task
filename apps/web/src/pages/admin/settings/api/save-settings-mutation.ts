import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminSettingsResponseSchema, type UpdateSettingsRequest } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import {
  ADMIN_SESSION_ENDED_MESSAGE,
  apiRequest,
  isApiError,
  serverFieldErrors,
} from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { settingsKeys } from './settings-queries';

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
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
      toast.success('Settings saved', {
        description: 'The changes are in the audit log with their before and after values.',
      });
    },
    // A refused value is shown on its field, so only a failure with no field gets a toast.
    onError: (error) => {
      if (Object.keys(serverFieldErrors(error)).length > 0) return;
      toast.error(
        isApiError(error) && (error.status === 401 || error.status === 403)
          ? ADMIN_SESSION_ENDED_MESSAGE
          : 'The settings could not be saved. Nothing was changed. Try again in a moment.',
      );
    },
  });
}
