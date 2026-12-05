import { Skeleton } from '@/shared/ui/skeleton';
import { CardSkeleton } from '@/shared/ui/skeleton-shapes';

/** What a guarded area shows while its first check runs: a heading bar and a card. */
export function RouteFallback() {
  return (
    <div role="status" className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
      <span className="sr-only">Loading</span>
      <Skeleton aria-hidden="true" className="h-8 w-48" />
      <CardSkeleton lines={4} />
    </div>
  );
}
