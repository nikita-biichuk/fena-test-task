import type { UseQueryResult } from '@tanstack/react-query';
import type { TemplatePreviewResponse } from '@fena-test-task/shared';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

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
            {/* A sandbox without allowances keeps the document inert, and its own page gives the layout its colors. */}
            <iframe
              data-testid="preview-body"
              title="Email as the customer receives it"
              sandbox=""
              srcDoc={preview.data.bodyHtml}
              className="h-[34rem] w-full rounded-lg border"
            />
          </section>
        ) : preview.isError ? (
          <ErrorAlert>The preview could not be made. Keep editing, it tries again.</ErrorAlert>
        ) : (
          <LoadingRegion label="Preparing the preview" className="flex flex-col gap-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-[30rem] w-full rounded-lg" />
          </LoadingRegion>
        )}
      </CardContent>
    </Card>
  );
}
