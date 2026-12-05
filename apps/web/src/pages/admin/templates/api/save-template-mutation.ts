import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminTemplateResponseSchema,
  type EmailTemplateInput,
  type EmailType,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { refreshTemplates } from './templates-queries';

export function useSaveTemplate(type: EmailType) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EmailTemplateInput) =>
      apiRequest(`/admin/templates/${type}`, {
        method: 'PUT',
        body: input,
        parse: (data) => adminTemplateResponseSchema.parse(data),
      }),
    onSuccess: () => refreshTemplates(queryClient),
  });
}
