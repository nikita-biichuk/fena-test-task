import { Skeleton } from '@/shared/ui/skeleton';
import { CardSkeleton, LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The tab list and the first tab's fields, with the save button below. */
export function SettingsSkeleton() {
  return (
    <LoadingRegion label="Loading settings" className="flex flex-col gap-6">
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-8 w-24 rounded-lg" />
        ))}
      </div>
      <CardSkeleton fields={2} />
      <Skeleton className="h-9 w-32 rounded-lg" />
    </LoadingRegion>
  );
}
