import { isRateLimited, rateLimitedMessage } from '@/shared/api';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';

interface LoadErrorAlertProps {
  /** What failed, as a sentence: "We could not load the orders.". */
  text: string;
  /** Called by the "Try again" button, usually the query's `refetch`. */
  onRetry: () => unknown;
  /** The error of the failed read. A 429 says "too many requests" instead of `text`. */
  error?: unknown;
}

/** The alert a page shows when its data failed to load, with a "Try again" button. */
export function LoadErrorAlert({ text, onRetry, error }: LoadErrorAlertProps) {
  return (
    <ErrorAlert descriptionClassName="flex flex-wrap items-center gap-3">
      {isRateLimited(error) ? rateLimitedMessage(error) : text}
      <Button type="button" variant="outline" size="sm" onClick={() => void onRetry()}>
        Try again
      </Button>
    </ErrorAlert>
  );
}
