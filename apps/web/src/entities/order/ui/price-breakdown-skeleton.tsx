import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

function RowSkeleton({ labelWidth, valueWidth }: { labelWidth: string; valueWidth: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <Skeleton className={`h-4 ${labelWidth}`} />
      <Skeleton className={`h-4 ${valueWidth}`} />
    </div>
  );
}

/** The rows of `PriceBreakdown` without a region of their own, for a page skeleton that already has one. */
export function PriceBreakdownRowsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <RowSkeleton labelWidth="w-20" valueWidth="w-16" />
      <RowSkeleton labelWidth="w-12" valueWidth="w-16" />
      <RowSkeleton labelWidth="w-24" valueWidth="w-14" />
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t pt-3">
        <Skeleton className="h-5 w-14" />
        <Skeleton className="h-6 w-20" />
      </div>
    </div>
  );
}

/** The rows of `PriceBreakdown` while the quote is worked out: subtotal, net, VAT, then the total. */
export function PriceBreakdownSkeleton() {
  return (
    <LoadingRegion label="Working out your prices">
      <PriceBreakdownRowsSkeleton />
    </LoadingRegion>
  );
}
