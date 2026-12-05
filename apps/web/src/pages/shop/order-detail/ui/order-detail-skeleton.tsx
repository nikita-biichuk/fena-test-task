import { Skeleton } from '@/shared/ui/skeleton';
import { CardSkeleton } from '@/shared/ui/skeleton-shapes';

/** The order header, then the items beside the payment panel, where they appear. */
export function OrderDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your order" className="flex flex-col gap-6">
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <CardSkeleton lines={5} />
        <CardSkeleton lines={4} />
      </div>
    </div>
  );
}
