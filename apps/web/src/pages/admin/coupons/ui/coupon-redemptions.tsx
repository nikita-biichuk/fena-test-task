import { TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { OrderLink } from '@/entities/order';
import { formatDateTime } from '@/shared/lib/format-date';
import { isApiError } from '@/shared/api';
import { useCursorParam } from '@/shared/lib/use-list-params';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { CursorPager } from '@/shared/ui/cursor-pager';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { adminCouponQueries } from '../api/admin-coupons-queries';

const REDEMPTION_LABELS = {
  reserved: 'Held by a pending order',
  consumed: 'Used',
  released: 'Given back',
} as const;

/** The redemptions of one coupon, newest first, paged by cursor (kept in the URL like every list). */
export function CouponRedemptions({ couponId }: { couponId: string }) {
  const { cursor, setCursor } = useCursorParam();
  const query = useQuery(adminCouponQueries.redemptions(couponId, cursor));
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
        {query.isPending ? <Skeleton className="h-24 rounded-lg" /> : null}
        {invalidCursor ? (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center gap-3">
              This page of the redemptions is no longer available.
              <Button type="button" variant="outline" size="sm" onClick={() => setCursor(null)}>
                Back to the first page
              </Button>
            </AlertDescription>
          </Alert>
        ) : query.isError && !data ? (
          <LoadErrorAlert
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
                        <Badge variant={redemption.status === 'consumed' ? 'default' : 'secondary'}>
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
            <CursorPager
              nextCursor={data.nextCursor}
              prevCursor={data.prevCursor}
              onCursor={setCursor}
              noun="redemptions"
            />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
