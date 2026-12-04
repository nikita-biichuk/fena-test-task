import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import {
  adminTemplateListResponseSchema,
  templatePreviewResponseSchema,
  type EmailType,
  type TemplatePreviewRequest,
} from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';

/** Query keys of the email templates page. */
export const templateKeys = {
  all: ['admin', 'templates'] as const,
};

/** Reads of the email templates page. */
export const templateQueries = {
  /** Every email type with its template, allowed variables and default wording. */
  list: () =>
    queryOptions({
      queryKey: templateKeys.all,
      queryFn: ({ signal }) =>
        apiRequest('/admin/templates', {
          signal,
          parse: (data) => adminTemplateListResponseSchema.parse(data),
        }),
    }),

  /**
   * The live preview: the text rendered with sample data by the server, through the same renderer
   * that builds real emails, plus what is wrong with the text. It saves nothing.
   */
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

/** Reads the template list and the audit log again, after a template changed. */
export function refreshTemplates(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: templateKeys.all, exact: true });
  void queryClient.invalidateQueries({ queryKey: auditKeys.all });
}
