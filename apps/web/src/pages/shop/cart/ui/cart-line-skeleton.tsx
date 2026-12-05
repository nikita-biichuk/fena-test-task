import { Skeleton } from '@/shared/ui/skeleton';

/** A cart row while the products load: icon tile, name and unit price, quantity stepper, total. */
export function CartLineSkeleton() {
  return (
    <li aria-hidden="true" className="flex items-center gap-4 py-4">
      <Skeleton className="size-12 shrink-0 rounded-lg" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-5 w-40 max-w-full" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-9 w-28 rounded-lg" />
      <Skeleton className="hidden h-5 w-16 sm:block" />
    </li>
  );
}
