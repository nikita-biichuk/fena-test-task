import type { ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import { isApiError } from '@/shared/api';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { AdminPageHeader } from './admin-page-header';

interface AdminDetailFrameProps<D> {
  query: UseQueryResult<D>;
  /** Singular and capitalised, such as "Order". It names the header while loading. */
  title: string;
  back: { to: string; label: string };
  skeleton: ReactNode;
  missingText: string;
  errorText: string;
  children: (data: D, back: ReactNode) => ReactNode;
}

/** The frame of an admin detail page: header, loading, not found or retryable error, content. */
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
        <ErrorAlert descriptionClassName="flex flex-wrap items-center gap-3">
          {missing ? missingText : errorText}
          {missing ? null : (
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          )}
        </ErrorAlert>
      </div>
    );
  }

  return children(query.data as D, backButton);
}
