import { Skeleton } from '@/shared/ui/skeleton';

export function RouteFallback() {
  return (
    <div role="status" className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
