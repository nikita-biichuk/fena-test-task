import { cn } from '@/shared/lib/utils';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

interface LoadingRegionProps {
  /** What is loading, read out as the region's name. */
  label: string;
  className?: string;
  children: React.ReactNode;
}

/** The one loading region: busy and named, with the skeleton pieces inside hidden from screen readers. */
export function LoadingRegion({ label, className, children }: LoadingRegionProps) {
  return (
    <div aria-busy="true" aria-label={label} className={className}>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  );
}

/** A table while its rows load: a header band and rows with a wide first cell, like the data tables. */
export function TableSkeleton({ columns = 5, rows = 6 }: { columns?: number; rows?: number }) {
  return (
    <div
      className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
      aria-hidden="true"
    >
      <div className="flex items-center gap-4 border-b bg-muted/60 px-4 py-3">
        {Array.from({ length: columns }, (_, column) => (
          <Skeleton
            key={column}
            className={cn('h-3.5 flex-1 bg-input/30', column === 0 && 'flex-[2]')}
          />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-4 border-b px-4 py-4 last:border-b-0">
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton
              key={column}
              className={cn(
                'h-4 flex-1',
                column === 0 && 'flex-[2]',
                column === columns - 1 && 'max-w-16',
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** A label above an input, as a form shows them. */
export function FieldSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-9 w-full rounded-lg" />
    </div>
  );
}

interface CardSkeletonProps {
  /** Lines of text under the title. */
  lines?: number;
  /** Fields (label and input) in place of text lines. */
  fields?: number;
  className?: string;
}

/** A card with a title and lines or fields, for any panel whose content is not known yet. */
export function CardSkeleton({ lines = 3, fields = 0, className }: CardSkeletonProps) {
  return (
    <Card className={className} aria-hidden="true">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {fields > 0
          ? Array.from({ length: fields }, (_, index) => <FieldSkeleton key={index} />)
          : Array.from({ length: lines }, (_, index) => (
              <Skeleton
                key={index}
                className={cn('h-4', index === lines - 1 ? 'w-2/3' : 'w-full')}
              />
            ))}
      </CardContent>
    </Card>
  );
}
