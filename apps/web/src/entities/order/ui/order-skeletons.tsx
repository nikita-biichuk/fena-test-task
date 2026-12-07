import { Skeleton } from '@/shared/ui/skeleton';

/** The item rows of `PriceLines`: an icon tile, a name with two detail lines, the price on the right. */
export function PriceLinesSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="flex flex-col divide-y divide-border">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-start justify-between gap-4 py-3">
          <div className="flex min-w-0 items-start gap-3">
            <Skeleton className="size-10 shrink-0 rounded-lg" />
            <div className="flex flex-col gap-1.5 pt-0.5">
              <Skeleton className="h-4 w-40 max-w-full" />
              <Skeleton className="h-3.5 w-36 max-w-full" />
              <Skeleton className="h-3.5 w-48 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-5 w-16 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** The rows of `OrderTimeline`: an icon dot and two lines each. */
export function OrderTimelineSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="size-7 shrink-0 rounded-full" />
          <div className="flex flex-col gap-1.5 pt-0.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}
