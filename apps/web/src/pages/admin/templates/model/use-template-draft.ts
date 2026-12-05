import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AdminTemplate } from '@fena-test-task/shared';
import { serverFieldErrors } from '@/shared/api';
import { useDebounced } from '@/shared/lib/use-debounced';
import { useSaveTemplate } from '../api/save-template-mutation';
import { templateQueries } from '../api/templates-queries';

/** How long typing pauses before the preview is asked for. */
const PREVIEW_DELAY_MS = 350;

type TemplateField = 'subject' | 'bodyMarkdown';

/**
 * The text being edited, what the server says about it, and whether it can be saved. The body's
 * ref is returned beside the draft, so the draft stays plain values and callbacks.
 */
export function useTemplateDraft(template: AdminTemplate) {
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.bodyMarkdown);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const save = useSaveTemplate(template.type);

  const settled = useDebounced({ subject, bodyMarkdown: body }, PREVIEW_DELAY_MS);
  const typing = settled.subject !== subject || settled.bodyMarkdown !== body;
  const preview = useQuery(templateQueries.preview(template.type, settled));
  const issues = typing ? [] : (preview.data?.issues ?? []);
  const checking = typing || preview.isFetching;

  const serverErrors = serverFieldErrors(save.error);
  const unchanged =
    subject.trim() === template.subject.trim() && body.trim() === template.bodyMarkdown.trim();
  const empty = subject.trim() === '' || body.trim() === '';

  /** An edit makes the last save result stale, so it is forgotten. */
  function forgetSaveResult() {
    if (save.isError || save.isSuccess) save.reset();
  }

  const draft = {
    subject,
    body,
    save,
    preview,
    issues,
    checking,
    unchanged,
    hasServerError: Object.keys(serverErrors).length > 0,
    canSave: !unchanged && !empty && !checking && issues.length === 0 && !save.isPending,
    issueOf: (path: TemplateField) =>
      serverErrors[path] ?? issues.find((issue) => issue.path === path)?.message,
    editSubject: (value: string) => {
      setSubject(value);
      forgetSaveResult();
    },
    editBody: (value: string) => {
      setBody(value);
      forgetSaveResult();
    },
    /** Puts `{{name}}` into the body where the cursor is, and puts the cursor after it. */
    insert: (name: string) => {
      const element = bodyRef.current;
      const start = element?.selectionStart ?? body.length;
      const end = element?.selectionEnd ?? start;
      const text = `{{${name}}}`;
      setBody(body.slice(0, start) + text + body.slice(end));
      requestAnimationFrame(() => {
        element?.focus();
        element?.setSelectionRange(start + text.length, start + text.length);
      });
      forgetSaveResult();
    },
  };
  return { draft, bodyRef };
}

/** What the editor reads from `useTemplateDraft`. */
export type TemplateDraft = ReturnType<typeof useTemplateDraft>['draft'];
