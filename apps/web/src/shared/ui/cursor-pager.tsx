import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';

interface CursorPagerProps {
  nextCursor: string | null;
  prevCursor: string | null;
  onCursor: (cursor: string) => void;
  /** For the label of the navigation, such as "orders". */
  noun: string;
  status?: string;
}

/**
 * There are no page numbers and no totals: the server only says whether a page exists on either
 * side.
 */
export function CursorPager({ nextCursor, prevCursor, onCursor, noun, status }: CursorPagerProps) {
  return (
    <nav
      aria-label={`Pages of ${noun}`}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p role="status" className="text-sm text-muted-foreground">
        {status ?? ''}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={prevCursor === null}
          onClick={() => prevCursor !== null && onCursor(prevCursor)}
        >
          <ChevronLeftIcon aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={nextCursor === null}
          onClick={() => nextCursor !== null && onCursor(nextCursor)}
        >
          Next
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
