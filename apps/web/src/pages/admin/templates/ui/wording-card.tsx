import type { RefObject } from 'react';
import { CircleCheckIcon, Loader2Icon } from 'lucide-react';
import { EMAIL_TEMPLATE_DEFINITIONS, type AdminTemplate } from '@fena-test-task/shared';
import { formatDateTime } from '@/shared/lib/time';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import type { TemplateDraft } from '../model/use-template-draft';
import { ResetTemplateDialog } from './reset-template-dialog';

interface WordingCardProps {
  template: AdminTemplate;
  draft: TemplateDraft;
  /** The body field, which the draft uses to insert a variable at the cursor. */
  bodyRef: RefObject<HTMLTextAreaElement | null>;
}

/** The subject and body fields of a template, its problems, and Save and Reset to default. */
export function WordingCard({ template, draft, bodyRef }: WordingCardProps) {
  return (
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
          {EMAIL_TEMPLATE_DEFINITIONS[template.type].description}{' '}
          {template.updatedBy && template.updatedAt
            ? `Last saved ${formatDateTime(template.updatedAt)}.`
            : 'Never edited.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <Field data-invalid={draft.issueOf('subject') ? true : undefined}>
          <FieldLabel htmlFor="template-subject">Subject</FieldLabel>
          <Input
            id="template-subject"
            value={draft.subject}
            maxLength={200}
            aria-invalid={draft.issueOf('subject') ? true : undefined}
            aria-describedby={draft.issueOf('subject') ? 'template-subject-error' : undefined}
            onChange={(event) => draft.editSubject(event.target.value)}
          />
          {draft.issueOf('subject') ? (
            <FieldError id="template-subject-error">{draft.issueOf('subject')}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={draft.issueOf('bodyMarkdown') ? true : undefined}>
          <FieldLabel htmlFor="template-body">Body (Markdown)</FieldLabel>
          <Textarea
            id="template-body"
            ref={bodyRef}
            value={draft.body}
            rows={12}
            maxLength={20000}
            className="min-h-56 font-mono text-sm"
            aria-invalid={draft.issueOf('bodyMarkdown') ? true : undefined}
            aria-describedby={`template-body-help${draft.issueOf('bodyMarkdown') ? ' template-body-error' : ''}`}
            onChange={(event) => draft.editBody(event.target.value)}
          />
          <FieldDescription id="template-body-help">
            Markdown only: raw HTML is shown as text. Use the variables below with double braces.
          </FieldDescription>
          {draft.issueOf('bodyMarkdown') ? (
            <FieldError id="template-body-error">{draft.issueOf('bodyMarkdown')}</FieldError>
          ) : null}
        </Field>

        {draft.issues.length > 1 ? (
          <ErrorAlert>
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {draft.issues.map((issue) => (
                <li key={`${issue.path}:${issue.message}`}>{issue.message}</li>
              ))}
            </ul>
          </ErrorAlert>
        ) : null}

        <div aria-live="polite" className="empty:hidden">
          {draft.save.isSuccess ? (
            <Alert>
              <CircleCheckIcon aria-hidden="true" />
              <AlertDescription>
                Saved. The change is in the audit log with its before and after text.
              </AlertDescription>
            </Alert>
          ) : null}
          {draft.save.isError && !draft.hasServerError ? (
            <ErrorAlert>The template could not be saved. Try again in a moment.</ErrorAlert>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!draft.canSave}>
            {draft.save.isPending ? (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            ) : null}
            Save template
          </Button>
          <ResetTemplateDialog template={template} dirty={!draft.unchanged} />
          <p className="text-sm text-muted-foreground" role="status">
            {draft.checking
              ? 'Checking…'
              : draft.issues.length > 0
                ? 'Fix the problems above to save.'
                : draft.unchanged
                  ? 'No unsaved changes.'
                  : 'Ready to save.'}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
