import type { ReactNode } from 'react';
import { RefreshCwIcon, WifiOffIcon } from 'lucide-react';
import { isRateLimited, rateLimitedMessage } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { StatePanel } from '@/shared/ui/state-panel';

interface LoadErrorAlertProps {
  text: ReactNode;
  onRetry: () => unknown;
  /** A 429 says "too many requests" instead of `text`. */
  error?: unknown;
  /** One row for a card inside a page; the default is a block for a whole screen or list. */
  compact?: boolean;
}

/** The designed state for a screen or card whose data did not load, with a retry. */
export function LoadErrorAlert({ text, onRetry, error, compact = false }: LoadErrorAlertProps) {
  return (
    <StatePanel
      role="alert"
      size={compact ? 'inline' : 'section'}
      tone="destructive"
      icon={WifiOffIcon}
      title="This did not load"
      actions={
        <Button
          type="button"
          variant="outline"
          size={compact ? 'sm' : 'default'}
          onClick={() => void onRetry()}
        >
          <RefreshCwIcon aria-hidden="true" />
          Try again
        </Button>
      }
    >
      {isRateLimited(error) ? rateLimitedMessage(error) : text}
    </StatePanel>
  );
}
