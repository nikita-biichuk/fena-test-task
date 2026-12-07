import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { FieldSkeleton, LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The subject line and the email frame of the preview, under a navy header band like the real layout. */
export function PreviewBodySkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-background p-4">
      <Skeleton className="h-5 w-2/3" />
      <hr />
      <div className="flex h-[34rem] w-full flex-col gap-4 rounded-lg border bg-muted/40 p-4">
        <Skeleton className="h-16 w-full rounded-md bg-border" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}

function WordingSkeleton() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-1/2" />
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <FieldSkeleton />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-56 w-full rounded-lg" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-4 w-32" />
        </div>
      </CardContent>
    </Card>
  );
}

function VariablesSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="ml-auto h-7 w-20 rounded-lg" />
        </div>
        <Skeleton className="h-4 w-56 max-w-full" />
      </CardContent>
    </Card>
  );
}

/** The wording and variables cards beside the live preview, as the editor lays them out. */
export function TemplatesSkeleton() {
  return (
    <LoadingRegion label="Loading templates" className="grid items-start gap-6 xl:grid-cols-2">
      <div className="flex flex-col gap-6">
        <WordingSkeleton />
        <VariablesSkeleton />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </CardHeader>
        <CardContent>
          <PreviewBodySkeleton />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}
