import type { ReactNode } from 'react';
import { ArrowLeftIcon, TriangleAlertIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import { isApiError } from '@/shared/api';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { AdminPageHeader } from './admin-page-header';

interface AdminDetailFrameProps<D> {
  query: UseQueryResult<D>;
  /** What the page shows, singular and capitalised, such as "Order". It names the header while loading. */
  title: string;
  /** The back button: where it goes and what it says, such as "All orders". */
  back: { to: string; label: string };
  /** What to show under the header while the record loads. */
  skeleton: ReactNode;
  /** The alert text for a record that does not exist (404). */
  missingText: string;
  /** What to say when the load failed for another reason, such as "We could not load this order.". */
  errorText: string;
  /** The loaded page. It gets the back button to put in its own header. */
  children: (data: D, back: ReactNode) => ReactNode;
}

/**
 * The frame every admin detail page shares: a header with the back button over a loading skeleton,
 * a "not found" or "could not load" alert (with a retry for the second), and then the page itself.
 */
export function AdminDetailFrame<D>({
  query,
  title,
  back,
  skeleton,
  missingText,
  errorText,
  children,
}: AdminDetailFrameProps<D>) {
  const backButton = (
    <Button asChild variant="outline" size="sm">
      <Link to={back.to}>
        <ArrowLeftIcon aria-hidden="true" />
        {back.label}
      </Link>
    </Button>
  );

  if (query.isPending) {
    return (
      <div
        className="flex flex-col gap-6"
        aria-busy="true"
        aria-label={`Loading the ${title.toLowerCase()}`}
      >
        <AdminPageHeader title={title} actions={backButton} />
        {skeleton}
      </div>
    );
  }

  if (query.isError) {
    const missing = isApiError(query.error) && query.error.status === 404;
    return (
      <div className="flex flex-col gap-6">
        <AdminPageHeader title={missing ? `${title} not found` : title} actions={backButton} />
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {missing ? missingText : errorText}
            {missing ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void query.refetch()}
              >
                Try again
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return children(query.data as D, backButton);
}
