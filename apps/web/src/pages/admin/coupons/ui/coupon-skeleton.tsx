import { usePagingParams } from '@/shared/lib/use-list-params';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { PagerSkeleton, TableSkeleton } from '@/shared/ui/skeleton-shapes';
import { REDEMPTION_COLUMNS } from './redemptions-table';

/** The redemptions table and its pager, as many rows as the page size holds. */
export function RedemptionsSkeleton({ rows }: { rows: number }) {
  return (
    <>
      <TableSkeleton bare columns={REDEMPTION_COLUMNS} rows={rows} />
      <PagerSkeleton />
    </>
  );
}

function UsageCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-8 w-8" />
          </div>
        ))}
        {[0, 1].map((index) => (
          <div key={index} className="col-span-2 flex flex-col gap-1.5 sm:col-span-3">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AssignCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-3.5 w-full" />
        </div>
        <Skeleton className="h-8 w-32 rounded-lg" />
      </CardContent>
    </Card>
  );
}

function HoldersCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-48" />
      </CardHeader>
      <CardContent className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-48 max-w-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** Usage and assign side by side, the holders, then the redemptions with their pager. */
export function CouponSkeleton() {
  const { limit } = usePagingParams();
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <UsageCardSkeleton />
        <AssignCardSkeleton />
      </div>
      <HoldersCardSkeleton />
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-24" />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <RedemptionsSkeleton rows={limit} />
        </CardContent>
      </Card>
    </>
  );
}
