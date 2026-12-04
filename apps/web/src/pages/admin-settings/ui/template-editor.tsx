import { useRef, useState } from 'react';
import { CircleCheckIcon, Loader2Icon, PlusIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { EMAIL_TEMPLATE_DEFINITIONS, type AdminTemplate } from '@fena-test-task/shared';
import { serverFieldErrors } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/format-date';
import { useDebounced } from '@/shared/lib/use-debounced';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { useSaveTemplate } from '../api/save-template-mutation';
import { templateQueries } from '../api/templates-queries';
import { ResetTemplateDialog } from './reset-template-dialog';

/** How long typing pauses before the preview is asked for. */
const PREVIEW_DELAY_MS = 350;

/**
 * The editor of one email template: its subject and Markdown body, the variables it may use (click to
 * insert one), a live preview the server renders with sample data, and Save and Reset to default.
 */
export function TemplateEditor({ template }: { template: AdminTemplate }) {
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
  const canSave = !unchanged && !empty && !checking && issues.length === 0 && !save.isPending;
  const issueOf = (path: 'subject' | 'bodyMarkdown') =>
    serverErrors[path] ?? issues.find((issue) => issue.path === path)?.message;

  function insert(name: string) {
    const element = bodyRef.current;
    const start = element?.selectionStart ?? body.length;
    const end = element?.selectionEnd ?? start;
    const text = `{{${name}}}`;
    setBody(body.slice(0, start) + text + body.slice(end));
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + text.length, start + text.length);
    });
    if (save.isError || save.isSuccess) save.reset();
  }

  const definition = EMAIL_TEMPLATE_DEFINITIONS[template.type];
  const sample = preview.data?.sample ?? {};

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <form
        className="flex min-w-0 flex-col gap-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canSave) save.mutate({ subject: subject.trim(), bodyMarkdown: body.trim() });
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2} className="flex flex-wrap items-center gap-2">
              Wording
              {template.isCustomized ? (
                <Badge variant="secondary">Edited</Badge>
              ) : (
                <Badge variant="outline">Default</Badge>
              )}
            </CardTitle>
            <CardDescription>
              {definition.description}{' '}
              {template.updatedBy && template.updatedAt
                ? `Last saved ${formatDateTime(template.updatedAt)}.`
                : 'Never edited.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <Field data-invalid={issueOf('subject') ? true : undefined}>
              <FieldLabel htmlFor="template-subject">Subject</FieldLabel>
              <Input
                id="template-subject"
                value={subject}
                maxLength={200}
                aria-invalid={issueOf('subject') ? true : undefined}
                aria-describedby={issueOf('subject') ? 'template-subject-error' : undefined}
                onChange={(event) => {
                  setSubject(event.target.value);
                  if (save.isError || save.isSuccess) save.reset();
                }}
              />
              {issueOf('subject') ? (
                <FieldError id="template-subject-error">{issueOf('subject')}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={issueOf('bodyMarkdown') ? true : undefined}>
              <FieldLabel htmlFor="template-body">Body (Markdown)</FieldLabel>
              <Textarea
                id="template-body"
                ref={bodyRef}
                value={body}
                rows={12}
                maxLength={20000}
                className="min-h-56 font-mono text-sm"
                aria-invalid={issueOf('bodyMarkdown') ? true : undefined}
                aria-describedby={`template-body-help${issueOf('bodyMarkdown') ? ' template-body-error' : ''}`}
                onChange={(event) => {
                  setBody(event.target.value);
                  if (save.isError || save.isSuccess) save.reset();
                }}
              />
              <FieldDescription id="template-body-help">
                Markdown only: raw HTML is shown as text. Use the variables below with double
                braces.
              </FieldDescription>
              {issueOf('bodyMarkdown') ? (
                <FieldError id="template-body-error">{issueOf('bodyMarkdown')}</FieldError>
              ) : null}
            </Field>

            {issues.length > 1 ? (
              <Alert variant="destructive" role="alert">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription>
                  <ul className="flex list-disc flex-col gap-1 pl-4">
                    {issues.map((issue) => (
                      <li key={`${issue.path}:${issue.message}`}>{issue.message}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            ) : null}

            <div aria-live="polite" className="empty:hidden">
              {save.isSuccess ? (
                <Alert>
                  <CircleCheckIcon aria-hidden="true" />
                  <AlertDescription>
                    Saved. The change is in the audit log with its before and after text.
                  </AlertDescription>
                </Alert>
              ) : null}
              {save.isError && Object.keys(serverErrors).length === 0 ? (
                <Alert variant="destructive" role="alert">
                  <TriangleAlertIcon aria-hidden="true" />
                  <AlertDescription>
                    The template could not be saved. Try again in a moment.
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!canSave}>
                {save.isPending ? (
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                ) : null}
                Save template
              </Button>
              <ResetTemplateDialog template={template} dirty={!unchanged} />
              <p className="text-sm text-muted-foreground" role="status">
                {checking
                  ? 'Checking…'
                  : issues.length > 0
                    ? 'Fix the problems above to save.'
                    : unchanged
                      ? 'No unsaved changes.'
                      : 'Ready to save.'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Variables
            </CardTitle>
            <CardDescription>
              Only these may be used. Required ones must appear in the subject or the body. Every
              value is escaped when the email is written.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {template.variables.map((variable) => (
                <li
                  key={variable.name}
                  className="flex flex-wrap items-start justify-between gap-2 py-2"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded bg-muted px-1.5 py-0.5 text-sm">{`{{${variable.name}}}`}</code>
                      <Badge variant={variable.required ? 'default' : 'outline'}>
                        {variable.required ? 'Required' : 'Optional'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {variable.description}
                      {sample[variable.name]
                        ? ` · sample: ${sample[variable.name]?.split('\n')[0]}`
                        : ''}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    aria-label={`Insert {{${variable.name}}} into the body`}
                    onClick={() => insert(variable.name)}
                  >
                    <PlusIcon aria-hidden="true" />
                    Insert
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </form>

      <Card className="min-w-0 self-start xl:sticky xl:top-6">
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>
            Live preview
          </CardTitle>
          <CardDescription>
            Written with sample data by the same renderer that builds real emails, so what you see
            is what a customer gets.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {preview.data ? (
            <section
              aria-label="Email preview"
              className="flex flex-col gap-3 rounded-lg border bg-background p-4"
            >
              <p className="text-sm">
                <span className="text-muted-foreground">Subject: </span>
                <strong data-testid="preview-subject">{preview.data.subject}</strong>
              </p>
              <hr />
              {/* The server renders with raw HTML off, escapes every value and sanitises the output. */}
              <div
                data-testid="preview-body"
                className="text-sm leading-relaxed break-words [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:font-semibold [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: preview.data.bodyHtml }}
              />
            </section>
          ) : preview.isError ? (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertDescription>
                The preview could not be made. Keep editing, it tries again.
              </AlertDescription>
            </Alert>
          ) : (
            <p className="text-sm text-muted-foreground" aria-busy="true">
              Preparing the preview…
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
