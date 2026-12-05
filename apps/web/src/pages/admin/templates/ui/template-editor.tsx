import type { AdminTemplate } from '@fena-test-task/shared';
import { useTemplateDraft } from '../model/use-template-draft';
import { PreviewCard } from './preview-card';
import { VariablesCard } from './variables-card';
import { WordingCard } from './wording-card';

/**
 * The editor of one email template: its subject and Markdown body, the variables it may use (click to
 * insert one), a live preview the server renders with sample data, and Save and Reset to default.
 */
export function TemplateEditor({ template }: { template: AdminTemplate }) {
  const { draft, bodyRef } = useTemplateDraft(template);
  const { save, canSave, subject, body } = draft;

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
        <WordingCard template={template} draft={draft} bodyRef={bodyRef} />
        <VariablesCard
          variables={template.variables}
          sample={draft.preview.data?.sample ?? {}}
          onInsert={draft.insert}
        />
      </form>

      <PreviewCard preview={draft.preview} />
    </div>
  );
}
