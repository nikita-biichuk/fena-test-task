import { ChevronRightIcon } from 'lucide-react';
import { Skeleton } from '@/shared/ui/skeleton';

/** One list row while it loads: a title with a badge, a detail line, the amount and the chevron. */
export function ListRowSkeleton() {
  return (
    <div
      data-slot="list-row-skeleton"
      className="flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="h-4 w-48 max-w-full" />
      </div>
      <Skeleton className="h-5 w-16" />
      <ChevronRightIcon className="size-4 shrink-0 text-muted" />
    </div>
  );
}
