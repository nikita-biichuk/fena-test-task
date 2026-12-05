import { Skeleton } from '@/shared/ui/skeleton';

/** Shown while a route's loader (the session check) runs on the first visit of a page. */
export function RouteFallback() {
  return (
    <div role="status" className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
