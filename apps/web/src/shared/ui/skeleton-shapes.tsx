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

/** What a table skeleton needs of a column: the title it prints, when the column has a plain one. */
export interface SkeletonColumn {
  header?: unknown;
}

function titleOf({ header }: SkeletonColumn): string {
  return typeof header === 'string' ? header : '';
}

/** The pager of a list while it loads: the status line, then the page size and the four buttons. */
export function PagerSkeleton() {
  return (
    <div className="@container" aria-hidden="true">
      <div className="flex flex-col gap-3 @4xl:flex-row @4xl:items-center @4xl:justify-between">
        <Skeleton className="h-5 w-48" />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-18 rounded-lg" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['w-20', 'w-24', 'w-18', 'w-18'].map((width, index) => (
              <Skeleton key={index} className={cn('h-8 rounded-lg', width)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface TableSkeletonProps {
  /** The list's real columns: their titles are printed, one cell each. */
  columns: readonly SkeletonColumn[];
  /** One row per row of the page. */
  rows: number;
  /** Below `sm` each row is a card with the title over each value, like a stacked `DataTable`. */
  stackOnPhone?: boolean;
  /** A table inside a card: no frame of its own and the tighter cells of a plain `Table`. */
  bare?: boolean;
}

/** A table while its rows load: the real column titles and as many rows as the page holds. */
export function TableSkeleton({
  columns,
  rows,
  stackOnPhone = false,
  bare = false,
}: TableSkeletonProps) {
  const titles = columns.map(titleOf);
  const cell = bare ? 'px-2' : 'px-3';
  return (
    <div className={cn(!bare && 'rounded-xl bg-card ring-1 ring-foreground/10')} aria-hidden="true">
      <div className={cn('overflow-hidden rounded-xl', stackOnPhone && 'max-sm:hidden')}>
        <table className={cn('w-full text-sm', bare ? 'min-w-md' : 'min-w-160')}>
          <thead>
            <tr className="border-b">
              {titles.map((title, column) => (
                <th
                  key={column}
                  className={cn('h-10 text-left font-medium whitespace-nowrap', cell)}
                >
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, row) => (
              <tr key={row} className="border-b last:border-0">
                {titles.map((_title, column) => (
                  <td key={column} className={cn('align-top', cell, bare ? 'py-2' : 'py-3')}>
                    <Skeleton className={cn('h-5', column === 0 ? 'w-20' : 'w-3/4 max-w-40')} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {stackOnPhone ? (
        <div className="sm:hidden">
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="border-b px-3 py-2 last:border-0">
              {titles.map((title, column) => (
                <div key={column} className="flex gap-3 py-2">
                  <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground">
                    {title}
                  </span>
                  <Skeleton className="h-5 w-32" />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The line under a detail page's title: a badge, then a line of facts. */
export function MetaLineSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Skeleton className="h-5 w-20 rounded-full" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
  );
}

/** A label above an input, as a form shows them, with a note line under it when the field has one. */
export function FieldSkeleton({ className, note = false }: { className?: string; note?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Skeleton className="h-5 w-28" />
      <Skeleton className="h-9 w-full rounded-lg" />
      {note ? <Skeleton className="h-4 w-64 max-w-full" /> : null}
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
