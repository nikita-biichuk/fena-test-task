import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminTemplateListResponseSchema,
  adminTemplateResponseSchema,
  templatePreviewResponseSchema,
  type EmailTemplateInput,
  type EmailType,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

const templatesKey = ['admin', 'templates'] as const;

/** The text being edited, as the preview takes it: not yet trimmed or checked. */
export interface TemplateText {
  subject: string;
  bodyMarkdown: string;
}

/** Reads of the email templates page. */
export const templateQueries = {
  /** Every email type with its template, allowed variables and default wording. */
  list: () =>
    queryOptions({
      queryKey: templatesKey,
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
  preview: (type: EmailType, text: TemplateText) =>
    queryOptions({
      queryKey: [...templatesKey, 'preview', type, text] as const,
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

function useTemplateWrites() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: templatesKey, exact: true });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
  };
}

/** Saves a template. A text with an undeclared variable or without a required one is refused with the field's error. */
export function useSaveTemplate(type: EmailType) {
  const refresh = useTemplateWrites();
  return useMutation({
    mutationFn: (input: EmailTemplateInput) =>
      apiRequest(`/admin/templates/${type}`, {
        method: 'PUT',
        body: input,
        parse: (data) => adminTemplateResponseSchema.parse(data),
      }),
    onSuccess: refresh,
  });
}

/** Puts the default subject and body back. */
export function useResetTemplate(type: EmailType) {
  const refresh = useTemplateWrites();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/templates/${type}/reset`, {
        method: 'POST',
        body: {},
        parse: (data) => adminTemplateResponseSchema.parse(data),
      }),
    onSuccess: refresh,
  });
}
