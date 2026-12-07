import { OVERVIEW_LATEST_ORDERS } from '@fena-test-task/shared';
import { ListRowSkeleton } from '@/widgets/account-list';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The Overview while it loads: the greeting, three figures and the latest orders. */
export function OverviewSkeleton() {
  return (
    <LoadingRegion label="Loading your overview" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Card key={index}>
            <CardHeader className="flex items-center gap-3">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-7 w-32 rounded-lg" />
        </div>
        {Array.from({ length: OVERVIEW_LATEST_ORDERS }, (_, index) => (
          <ListRowSkeleton key={index} />
        ))}
      </div>
    </LoadingRegion>
  );
}
