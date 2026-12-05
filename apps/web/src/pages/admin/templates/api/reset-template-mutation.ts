import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminTemplateResponseSchema, type EmailType } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { refreshTemplates } from './templates-queries';

export function useResetTemplate(type: EmailType) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/templates/${type}/reset`, {
        method: 'POST',
        body: {},
        parse: (data) => adminTemplateResponseSchema.parse(data),
      }),
    onSuccess: () => refreshTemplates(queryClient),
  });
}
