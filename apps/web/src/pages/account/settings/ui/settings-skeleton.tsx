import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { FieldSkeleton, LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The Settings page while it loads: the details form and the danger zone, laid out like the real ones. */
export function SettingsSkeleton() {
  return (
    <LoadingRegion label="Loading your settings" className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-5 w-full max-w-md" />
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <FieldSkeleton />
          <FieldSkeleton note />
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-8 w-28 rounded-lg" />
            <Skeleton className="h-4 w-28" />
          </div>
        </CardContent>
      </Card>
      <Card className="ring-destructive/40">
        <CardHeader>
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-8 w-32 rounded-lg" />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}
