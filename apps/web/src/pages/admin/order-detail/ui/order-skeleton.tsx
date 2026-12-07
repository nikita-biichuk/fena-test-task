import { PriceBreakdownRowsSkeleton, PriceLinesSkeleton } from '@/entities/order';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { TableSkeleton } from '@/shared/ui/skeleton-shapes';

const PAYMENT_COLUMNS = ['Time', 'Outcome', 'Amount', 'Provider reference'];

function ItemsCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-32" />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <PriceLinesSkeleton rows={3} />
        <PriceBreakdownRowsSkeleton />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </CardContent>
    </Card>
  );
}

function PaymentsCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-36" />
      </CardHeader>
      <CardContent>
        <TableSkeleton bare columns={PAYMENT_COLUMNS.map((header) => ({ header }))} rows={1} />
      </CardContent>
    </Card>
  );
}

function TimelineCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-24" />
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex gap-3">
            <Skeleton className="mt-1.5 size-2.5 shrink-0 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-64 max-w-full" />
              <Skeleton className="h-6 w-16" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function FactsCardSkeleton() {
  return (
    <Card size="sm">
      <CardHeader>
        <Skeleton className="h-5 w-16" />
      </CardHeader>
      <CardContent className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {[0, 1, 2, 3, 4, 5, 6].map((index) => (
          <div key={index} className="col-span-2 grid grid-cols-subgrid items-center">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-32" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SideCardSkeleton({ lines }: { lines: number }) {
  return (
    <Card size="sm">
      <CardHeader>
        <Skeleton className="h-5 w-16" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton key={index} className="h-4 w-40 max-w-full" />
        ))}
        <Skeleton className="h-7 w-full rounded-lg" />
      </CardContent>
    </Card>
  );
}

/** The two columns of an admin order: items, payment attempts and timeline beside the facts, actions and refund. */
export function AdminOrderSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <ItemsCardSkeleton />
        <PaymentsCardSkeleton />
        <TimelineCardSkeleton />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <FactsCardSkeleton />
        <SideCardSkeleton lines={0} />
        <SideCardSkeleton lines={2} />
      </div>
    </div>
  );
}
