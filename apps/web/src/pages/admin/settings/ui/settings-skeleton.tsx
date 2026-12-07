import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

function SettingSkeleton() {
  return (
    <div className="flex flex-col gap-3 border-t pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className="flex max-w-prose flex-col gap-1.5">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-9 w-full max-w-xs rounded-lg" />
        <Skeleton className="h-3.5 w-44" />
      </div>
      <Skeleton className="h-3.5 w-52" />
    </div>
  );
}

/** The tab list, the first tab's section with two settings, then Save, Discard and the status line. */
export function SettingsSkeleton() {
  return (
    <LoadingRegion label="Loading settings" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-96 max-w-full rounded-lg" />
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <SettingSkeleton />
          <SettingSkeleton />
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-8 w-32 rounded-lg" />
        <Skeleton className="h-8 w-32 rounded-lg" />
        <Skeleton className="h-4 w-28" />
      </div>
    </LoadingRegion>
  );
}
