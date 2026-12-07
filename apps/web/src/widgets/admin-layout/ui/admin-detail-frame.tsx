import type { ReactNode } from 'react';
import { ArrowLeftIcon, SearchXIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import { isApiError } from '@/shared/api';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { LoadingRegion, MetaLineSkeleton } from '@/shared/ui/skeleton-shapes';
import { StatePanel } from '@/shared/ui/state-panel';
import { Button } from '@/shared/ui/button';
import { AdminPageHeader } from './admin-page-header';

interface AdminDetailFrameProps<D> {
  query: UseQueryResult<D>;
  /** Singular and capitalised, such as "Order". It names the header while loading. */
  title: string;
  /** The h1 while loading when the URL already tells more than the noun, such as "Order F6CF7885". */
  heading?: string;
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
  heading,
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
      <div className="flex flex-col gap-6">
        <AdminPageHeader title={heading ?? title} actions={backButton} />
        <LoadingRegion label={`Loading the ${title.toLowerCase()}`} className="flex flex-col gap-6">
          {/* Pulled up under the h1 like the description it stands for, which the header has no gap above. */}
          <MetaLineSkeleton className="-mt-5" />
          {skeleton}
        </LoadingRegion>
      </div>
    );
  }

  if (query.isError) {
    const missing = isApiError(query.error) && query.error.status === 404;
    return (
      <div className="flex flex-col gap-6">
        <AdminPageHeader title={missing ? `${title} not found` : title} actions={backButton} />
        {missing ? (
          <StatePanel role="alert" size="section" icon={SearchXIcon} title={`${title} not found`}>
            {missingText}
          </StatePanel>
        ) : (
          <LoadErrorAlert text={errorText} error={query.error} onRetry={query.refetch} />
        )}
      </div>
    );
  }

  return children(query.data as D, backButton);
}
