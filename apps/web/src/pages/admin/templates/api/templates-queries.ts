import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import {
  adminTemplateListResponseSchema,
  templatePreviewResponseSchema,
  type EmailType,
  type TemplatePreviewRequest,
} from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';

const templateKeys = {
  all: ['admin', 'templates'] as const,
};

export const templateQueries = {
  list: () =>
    queryOptions({
      queryKey: templateKeys.all,
      queryFn: ({ signal }) =>
        apiRequest('/admin/templates', {
          signal,
          parse: (data) => adminTemplateListResponseSchema.parse(data),
        }),
    }),

  /** It saves nothing. */
  preview: (type: EmailType, text: TemplatePreviewRequest) =>
    queryOptions({
      queryKey: [...templateKeys.all, 'preview', type, text] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/templates/${type}/preview`, {
          method: 'POST',
          body: text,
          signal,
          parse: (data) => templatePreviewResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
      staleTime: Infinity,
    }),
};

export function refreshTemplates(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: templateKeys.all, exact: true });
  void queryClient.invalidateQueries({ queryKey: auditKeys.all });
}
