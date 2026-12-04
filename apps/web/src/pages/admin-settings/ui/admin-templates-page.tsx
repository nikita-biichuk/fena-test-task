import { TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { EMAIL_TYPES, type EmailType } from '@fena-test-task/shared';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { EMAIL_TYPE_LABELS } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { templateQueries } from '../api/templates-queries';
import { TemplateEditor } from './template-editor';

const isEmailType = (value: string | null): value is EmailType =>
  (EMAIL_TYPES as readonly string[]).includes(value ?? '');

/**
 * `/admin/templates`: the wording of every email the shop sends. Pick a type, edit its subject and
 * Markdown body, see the variables it may use and a live preview with sample data, and save or reset
 * it. A template that uses an undeclared variable or drops a required one cannot be saved.
 */
export function AdminTemplatesPage() {
  const [params] = useSearchParams();
  const requested = params.get('type');
  const type: EmailType = isEmailType(requested) ? requested : (EMAIL_TYPES[0] as EmailType);
  const templates = useQuery(templateQueries.list());
  const selected = templates.data?.templates.find((template) => template.type === type);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Email templates"
        description="Edit the subject and Markdown body of each email without a deploy. A change applies to emails written after it; an email already waiting keeps the text it was written with."
      />

      <nav aria-label="Email types">
        <ul className="flex flex-wrap gap-2">
          {EMAIL_TYPES.map((value) => {
            const template = templates.data?.templates.find((item) => item.type === value);
            return (
              <li key={value}>
                <Button asChild variant={value === type ? 'default' : 'outline'} size="sm">
                  <Link
                    to={{ search: value === EMAIL_TYPES[0] ? '' : `?type=${value}` }}
                    aria-current={value === type ? 'page' : undefined}
                  >
                    {EMAIL_TYPE_LABELS[value]}
                    {template?.isCustomized ? (
                      <Badge variant="secondary" className="ml-1">
                        Edited
                      </Badge>
                    ) : null}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      </nav>

      {templates.isPending ? (
        <div aria-busy="true" aria-label="Loading templates" className="flex flex-col gap-4">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : null}
      {templates.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load the templates.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void templates.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {selected ? (
        // Keyed by what is stored, so after a save or a reset the editor starts from the stored text.
        <TemplateEditor
          key={`${selected.type}:${selected.updatedAt ?? 'default'}:${selected.subject.length}:${selected.bodyMarkdown.length}`}
          template={selected}
        />
      ) : null}
    </div>
  );
}
