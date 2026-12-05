import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminTemplateResponseSchema,
  type EmailTemplateInput,
  type EmailType,
} from '@fena-test-task/shared';
import { apiRequest, isApiError } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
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
    onSuccess: () => {
      toast.success('Template saved', {
        description: 'The change is in the audit log with its before and after text.',
      });
      return refreshTemplates(queryClient);
    },
    // A refused wording is listed above the form; any other failure is a toast.
    onError: (error) => {
      if (!isApiError(error, 'VALIDATION_FAILED')) {
        toast.error('The template could not be saved. Try again in a moment.');
      }
    },
  });
}
