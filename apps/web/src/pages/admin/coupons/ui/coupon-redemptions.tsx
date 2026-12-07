import { useQuery } from '@tanstack/react-query';
import { listFrameState } from '@/shared/lib/list-frame-state';
import { usePagingParams } from '@/shared/lib/use-list-params';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { PagedRows } from '@/shared/ui/paged-rows';
import { StaleCursorNotice } from '@/shared/ui/stale-cursor-notice';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';
import { adminCouponQueries } from '../api/admin-coupons-queries';
import { RedemptionsSkeleton } from './coupon-skeleton';
import { RedemptionsTable } from './redemptions-table';

/** Paged by cursor, with the cursor and page size kept in the URL like every list. */
export function CouponRedemptions({ couponId }: { couponId: string }) {
  const paging = usePagingParams();
  const query = useQuery(adminCouponQueries.redemptions(couponId, paging));
  const data = query.data;
  const { hasRows, hasWayOn, invalidCursor } = listFrameState(query);

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Redemptions
        </CardTitle>
        <CardDescription>Newest first.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {query.isPending ? (
          <LoadingRegion label="Loading the redemptions" className="flex flex-col gap-4">
            <RedemptionsSkeleton rows={paging.limit} />
          </LoadingRegion>
        ) : null}
        {invalidCursor ? (
          <StaleCursorNotice noun="the redemptions" onFirstPage={() => paging.setCursor(null)} />
        ) : query.isError && !data ? (
          <LoadErrorAlert
            compact
            text="We could not load the redemptions."
            error={query.error}
            onRetry={query.refetch}
          />
        ) : null}
        {data && !hasRows && !hasWayOn ? (
          <p className="text-sm text-muted-foreground">No order has used this coupon yet.</p>
        ) : null}
        {data && (hasRows || hasWayOn) ? (
          <PagedRows page={data} paging={paging} noun="redemptions" hasRows={hasRows}>
            <RedemptionsTable items={data.items} />
          </PagedRows>
        ) : null}
      </CardContent>
    </Card>
  );
}
