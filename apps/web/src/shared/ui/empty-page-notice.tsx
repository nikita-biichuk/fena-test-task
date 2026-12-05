import { Button } from '@/shared/ui/button';

interface EmptyPageNoticeProps {
  onFirstPage: () => void;
}

/**
 * The rows left the list while the reader was on a neighbouring page, so it gives a way back to the
 * first page next to the Previous and Next the server still gave.
 */
export function EmptyPageNotice({ onFirstPage }: EmptyPageNoticeProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-6">
      <p className="text-muted-foreground">Nothing is left on this page.</p>
      <Button type="button" variant="outline" size="sm" onClick={onFirstPage}>
        Back to the first page
      </Button>
    </div>
  );
}
