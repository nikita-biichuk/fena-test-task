import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';

interface CursorPagerProps {
  /** The cursor of the next page, `null` on the last one (Next is disabled). */
  nextCursor: string | null;
  /** The cursor of the previous page, `null` on the first one (Previous is disabled). */
  prevCursor: string | null;
  /** Called with the cursor to show. */
  onCursor: (cursor: string) => void;
  /** The plural of what is listed, for the label of the navigation: "orders". */
  noun: string;
  /** What to say next to the buttons, such as how many rows this page holds. */
  status?: string;
}

/**
 * Previous and Next for a list paged by cursor. There are no page numbers and no totals: the
 * server only says whether a page exists on either side, and each button is disabled when it does not.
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
