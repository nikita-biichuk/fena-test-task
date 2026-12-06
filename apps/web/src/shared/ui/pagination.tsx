import { useId } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from 'lucide-react';
import { LAST_PAGE_CURSOR } from '@fena-test-task/shared';
import { PAGE_SIZES } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { OptionSelect } from '@/shared/ui/option-select';

interface PaginationProps {
  /** The plural name of the list, such as "orders": it goes into the names of the controls. */
  noun: string;
  /** Rows on the page now. */
  count: number;
  limit: number;
  nextCursor: string | null;
  prevCursor: string | null;
  /** `null` is the first page. */
  onCursor: (cursor: string | null) => void;
  onLimit: (limit: number) => void;
}

const SIZE_OPTIONS = PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }));

function rowsOf(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun.replace(/s$/, '') : noun}`;
}

/** No page numbers and no totals: the server only says whether a page exists on either side. */
export function Pagination({
  noun,
  count,
  limit,
  nextCursor,
  prevCursor,
  onCursor,
  onLimit,
}: PaginationProps) {
  const sizeId = useId();
  const atFirst = prevCursor === null;
  const atLast = nextCursor === null;

  return (
    <nav
      aria-label={`Pages of ${noun}`}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p role="status" className="text-sm text-muted-foreground">
        Showing {rowsOf(count, noun)}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={sizeId} className="whitespace-nowrap">
            Rows per page
          </Label>
          <OptionSelect
            id={sizeId}
            className="w-20"
            value={String(limit)}
            options={SIZE_OPTIONS}
            onChange={(value) => onLimit(Number(value))}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`First page of ${noun}`}
            disabled={atFirst}
            onClick={() => onCursor(null)}
          >
            <ChevronsLeftIcon aria-hidden="true" />
            First
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Previous page of ${noun}`}
            disabled={atFirst}
            onClick={() => prevCursor !== null && onCursor(prevCursor)}
          >
            <ChevronLeftIcon aria-hidden="true" />
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Next page of ${noun}`}
            disabled={atLast}
            onClick={() => nextCursor !== null && onCursor(nextCursor)}
          >
            Next
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Last page of ${noun}`}
            disabled={atLast}
            onClick={() => onCursor(LAST_PAGE_CURSOR)}
          >
            Last
            <ChevronsRightIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
