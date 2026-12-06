import { useQuery } from '@tanstack/react-query';
import { OrderLink } from '@/entities/order';
import { formatDateTime } from '@/shared/lib/time';
import { isApiError } from '@/shared/api';
import { usePagingParams } from '@/shared/lib/use-list-params';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Pagination } from '@/shared/ui/pagination';
import { LoadingRegion, TableSkeleton } from '@/shared/ui/skeleton-shapes';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { adminCouponQueries } from '../api/admin-coupons-queries';

const REDEMPTION_LABELS = {
  reserved: 'Held by a pending order',
  consumed: 'Used',
  released: 'Given back',
} as const;

/** Paged by cursor, with the cursor and page size kept in the URL like every list. */
export function CouponRedemptions({ couponId }: { couponId: string }) {
  const { cursor, limit, setCursor, setLimit } = usePagingParams();
  const query = useQuery(adminCouponQueries.redemptions(couponId, { cursor, limit }));
  const data = query.data;
  const invalidCursor = query.isError && isApiError(query.error, 'INVALID_CURSOR');
  const hasWayOn = data !== undefined && (data.prevCursor !== null || data.nextCursor !== null);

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
          <LoadingRegion label="Loading the redemptions">
            <TableSkeleton columns={4} rows={3} />
          </LoadingRegion>
        ) : null}
        {invalidCursor ? (
          <ErrorAlert descriptionClassName="flex flex-wrap items-center gap-3">
            This page of the redemptions is no longer available.
            <Button type="button" variant="outline" size="sm" onClick={() => setCursor(null)}>
              Back to the first page
            </Button>
          </ErrorAlert>
        ) : query.isError && !data ? (
          <LoadErrorAlert
            compact
            text="We could not load the redemptions."
            error={query.error}
            onRetry={query.refetch}
          />
        ) : null}
        {data && data.items.length === 0 && !hasWayOn ? (
          <p className="text-sm text-muted-foreground">No order has used this coupon yet.</p>
        ) : null}
        {data && (data.items.length > 0 || hasWayOn) ? (
          <>
            {data.items.length > 0 ? (
              <Table aria-label="Redemptions" style={{ minWidth: '32rem' }}>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col">Customer</TableHead>
                    <TableHead scope="col">Order</TableHead>
                    <TableHead scope="col">Status</TableHead>
                    <TableHead scope="col">Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((redemption) => (
                    <TableRow key={redemption.id}>
                      <TableCell className="break-all">
                        {redemption.customer?.email ?? 'Unknown customer'}
                      </TableCell>
                      <TableCell>
                        <OrderLink orderId={redemption.orderId} />
                      </TableCell>
                      <TableCell>
                        <Badge variant={redemption.status === 'consumed' ? 'success' : 'secondary'}>
                          {REDEMPTION_LABELS[redemption.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        <time dateTime={redemption.createdAt}>
                          {formatDateTime(redemption.createdAt)}
                        </time>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyPageNotice onFirstPage={() => setCursor(null)} />
            )}
            <Pagination
              noun="redemptions"
              count={data.items.length}
              limit={limit}
              nextCursor={data.nextCursor}
              prevCursor={data.prevCursor}
              onCursor={setCursor}
              onLimit={setLimit}
            />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
