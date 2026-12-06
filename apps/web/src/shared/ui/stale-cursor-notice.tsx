import { Button } from '@/shared/ui/button';
import { ErrorAlert } from '@/shared/ui/error-alert';

interface StaleCursorNoticeProps {
  /** Finishes "This page of ...", so the caller says whose list it is: "the orders", "your orders". */
  noun: string;
  onFirstPage: () => void;
}

/** A refused cursor, a link edited by hand or one that outlived its rows; offers page one. */
export function StaleCursorNotice({ noun, onFirstPage }: StaleCursorNoticeProps) {
  return (
    <ErrorAlert descriptionClassName="flex flex-wrap items-center gap-3">
      This page of {noun} is no longer available.
      <Button type="button" variant="outline" size="sm" onClick={onFirstPage}>
        Back to the first page
      </Button>
    </ErrorAlert>
  );
}
