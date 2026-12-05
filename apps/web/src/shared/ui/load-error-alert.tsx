import { isRateLimited, rateLimitedMessage } from '@/shared/api';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';

interface LoadErrorAlertProps {
  text: string;
  onRetry: () => unknown;
  /** A 429 says "too many requests" instead of `text`. */
  error?: unknown;
}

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
