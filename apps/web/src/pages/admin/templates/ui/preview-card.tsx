import type { UseQueryResult } from '@tanstack/react-query';
import type { TemplatePreviewResponse } from '@fena-test-task/shared';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

/** The classes that style the sanitised HTML the server returns. */
const PREVIEW_BODY_CLASSES =
  'text-sm leading-relaxed break-words [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:font-semibold [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5';

/** The email as a customer would get it, rendered by the server with sample data. */
export function PreviewCard({ preview }: { preview: UseQueryResult<TemplatePreviewResponse> }) {
  return (
    <Card className="min-w-0 self-start xl:sticky xl:top-6">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Live preview
        </CardTitle>
        <CardDescription>
          Written with sample data by the same renderer that builds real emails, so what you see is
          what a customer gets.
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
              className={PREVIEW_BODY_CLASSES}
              dangerouslySetInnerHTML={{ __html: preview.data.bodyHtml }}
            />
          </section>
        ) : preview.isError ? (
          <ErrorAlert>The preview could not be made. Keep editing, it tries again.</ErrorAlert>
        ) : (
          <p className="text-sm text-muted-foreground" aria-busy="true">
            Preparing the preview…
          </p>
        )}
      </CardContent>
    </Card>
  );
}
