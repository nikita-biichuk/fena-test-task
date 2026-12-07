import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The icon tile beside the card's label and figure, as every dashboard card has. */
function TileHeader({ label, value }: { label: string; value: string }) {
  return (
    <CardHeader className="flex items-start gap-3">
      <Skeleton className="size-9 shrink-0 rounded-lg" />
      <div className="flex w-full flex-col gap-1.5">
        <Skeleton className={`h-5 ${label}`} />
        <Skeleton className={value} />
      </div>
    </CardHeader>
  );
}

function OrdersByStatusSkeleton() {
  return (
    <Card>
      <TileHeader label="w-28" value="h-5 w-full" />
      <CardContent className="grid grid-cols-2 gap-x-4 gap-y-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-8 w-10" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function RateCardSkeleton() {
  return (
    <Card>
      <TileHeader label="w-20" value="h-9 w-24" />
      <CardContent className="flex flex-col gap-2">
        <Skeleton className="h-5 w-40 max-w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-1/2" />
      </CardContent>
    </Card>
  );
}

function FailedEmailsSkeleton() {
  return (
    <Card>
      <TileHeader label="w-28" value="h-8 w-10" />
      <CardContent className="flex flex-col gap-2">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-36 rounded-lg" />
      </CardContent>
    </Card>
  );
}

function CurrencyCardSkeleton() {
  return (
    <Card>
      <TileHeader label="w-32" value="h-9 w-32" />
      <CardContent className="flex flex-col gap-1">
        {[0, 1].map((index) => (
          <div key={index} className="flex justify-between gap-3">
            <Skeleton className="h-5 w-12" />
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function ShortcutSkeleton() {
  return (
    <Card>
      <TileHeader label="w-28" value="h-8 w-28" />
      <CardContent className="flex flex-col gap-3">
        <Skeleton className="h-5 w-full max-w-md" />
        <Skeleton className="h-8 w-40 rounded-lg" />
      </CardContent>
    </Card>
  );
}

/** The figures, the revenue by currency and the two shortcuts, in the grids the real page uses. */
export function DashboardSkeleton() {
  return (
    <LoadingRegion label="Loading the dashboard" className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <OrdersByStatusSkeleton />
        <RateCardSkeleton />
        <RateCardSkeleton />
        <FailedEmailsSkeleton />
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-5 w-full max-w-prose" />
          <Skeleton className="h-5 w-1/3" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CurrencyCardSkeleton />
          <CurrencyCardSkeleton />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <ShortcutSkeleton />
        <ShortcutSkeleton />
      </div>
    </LoadingRegion>
  );
}
