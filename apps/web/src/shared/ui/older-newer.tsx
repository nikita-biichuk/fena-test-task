import { Button } from '@/shared/ui/button';

/**
 * Two buttons to walk a newest first list one page at a time: "Show newer" from page 2 on, and
 * "Show older" while the server says older rows exist. Renders nothing for a list of one page.
 */
export function OlderNewer({
  page,
  hasMore,
  onPage,
  noun,
}: {
  page: number;
  hasMore: boolean;
  onPage: (page: number) => void;
  /** What the rows are, plural, for the button labels: "orders". */
  noun: string;
}) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label={`More ${noun}`} className="flex flex-wrap items-center gap-3">
      {page > 1 ? (
        <Button type="button" variant="outline" onClick={() => onPage(page - 1)}>
          Show newer {noun}
        </Button>
      ) : null}
      {hasMore ? (
        <Button type="button" variant="outline" onClick={() => onPage(page + 1)}>
          Show older {noun}
        </Button>
      ) : null}
      <span className="text-sm text-muted-foreground">Page {page}</span>
    </nav>
  );
}
