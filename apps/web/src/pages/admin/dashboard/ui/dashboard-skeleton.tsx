import { CardSkeleton } from '@/shared/ui/skeleton-shapes';
import { Card, CardContent } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

/** The four figures, the revenue panel and the shortcuts, in the places they appear. */
export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the dashboard" className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index} aria-hidden="true">
            <CardContent className="flex flex-col gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-9 w-32" />
              <Skeleton className="h-3.5 w-20" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card aria-hidden="true">
        <CardContent className="flex flex-col gap-4">
          <Skeleton className="h-5 w-40" />
          <div className="flex h-40 items-end gap-2">
            {[40, 65, 50, 80, 60, 90, 70].map((height, index) => (
              <Skeleton key={index} className="flex-1" style={{ height: `${height}%` }} />
            ))}
          </div>
        </CardContent>
      </Card>
      <CardSkeleton lines={2} />
    </div>
  );
}
