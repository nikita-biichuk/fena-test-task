import {
  OrderTimelineSkeleton,
  PriceBreakdownRowsSkeleton,
  PriceLinesSkeleton,
} from '@/entities/order';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The order header and badge, the items with their totals, then the payment and activity cards. */
export function OrderDetailSkeleton() {
  return (
    <LoadingRegion label="Loading your order" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-56 max-w-full sm:h-9" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-16" />
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <PriceLinesSkeleton rows={3} />
            <PriceBreakdownRowsSkeleton />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-20" />
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-8 w-40 rounded-lg" />
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-20" />
            </CardHeader>
            <CardContent>
              <OrderTimelineSkeleton rows={4} />
            </CardContent>
          </Card>
        </div>
      </div>
    </LoadingRegion>
  );
}
