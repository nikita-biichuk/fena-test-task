import { ArrowLeftIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import type { AdminCouponDetail } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { isApiError } from '@/shared/api';
import { adminOrderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { adminCouponQueries } from '../api/admin-coupons-queries';
import { AssignCouponForm } from './assign-coupon-form';
import { CouponStatusBadge } from './coupon-status-badge';
import { ExpireCouponDialog } from './expire-coupon-dialog';

const REDEMPTION_LABELS = {
  reserved: 'Held by a pending order',
  consumed: 'Used',
  released: 'Given back',
} as const;

/**
 * `/admin/coupons/:couponId`: one coupon. Its rules and usage, the customers who hold it (and a way to
 * add more), every redemption with its order, and Expire.
 */
export function AdminCouponDetailPage() {
  const { couponId = '' } = useParams();
  const query = useQuery(adminCouponQueries.detail(couponId));

  const back = (
    <Button asChild variant="outline" size="sm">
      <Link to={routePaths.adminCoupons}>
        <ArrowLeftIcon aria-hidden="true" />
        All coupons
      </Link>
    </Button>
  );

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading the coupon">
        <AdminPageHeader title="Coupon" actions={back} />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    );
  }
  if (query.isError) {
    const missing = isApiError(query.error) && query.error.status === 404;
    return (
      <div className="flex flex-col gap-6">
        <AdminPageHeader title={missing ? 'Coupon not found' : 'Coupon'} actions={back} />
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {missing ? 'No coupon has this ID.' : 'We could not load this coupon.'}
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
  return <CouponDetail detail={query.data} back={back} />;
}

function CouponDetail({ detail, back }: { detail: AdminCouponDetail; back: React.ReactNode }) {
  const { coupon, customers, redemptions } = detail;
  const used = coupon.redemptions.consumed + coupon.redemptions.reserved;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={coupon.code}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <CouponStatusBadge expired={coupon.expired} />
            {coupon.discountPercentage}% off
            {coupon.category ? `, ${coupon.category} only` : ', all items'}
          </span>
        }
        actions={
          <>
            {back}
            {coupon.expired ? null : <ExpireCouponDialog couponId={coupon.id} code={coupon.code} />}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Usage
            </CardTitle>
            <CardDescription>
              Held and used count against the limit. A redemption is given back when its order
              expires.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
              <Stat label="Used" value={coupon.redemptions.consumed} />
              <Stat label="Held by pending orders" value={coupon.redemptions.reserved} />
              <Stat label="Given back" value={coupon.redemptions.released} />
              <div className="col-span-2 flex flex-col sm:col-span-3">
                <dt className="text-muted-foreground">Limit</dt>
                <dd>
                  {coupon.maxRedemptions === null
                    ? 'No limit'
                    : `${used} of ${coupon.maxRedemptions} used or held`}
                </dd>
              </div>
              <div className="col-span-2 flex flex-col sm:col-span-3">
                <dt className="text-muted-foreground">Expires</dt>
                <dd>{coupon.expiresAt ? formatDateTime(coupon.expiresAt) : 'Never'}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Assign to customers
            </CardTitle>
            <CardDescription>Only customers who hold a coupon can use it.</CardDescription>
          </CardHeader>
          <CardContent>
            <AssignCouponForm couponId={coupon.id} expired={coupon.expired} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>
            Customers who hold it ({coupon.assignedCount})
          </CardTitle>
          {customers.length < coupon.assignedCount ? (
            <CardDescription>
              Showing the {customers.length} most recently assigned.
            </CardDescription>
          ) : null}
        </CardHeader>
        <CardContent>
          {customers.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nobody holds this coupon yet.</p>
          ) : (
            <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {customers.map((customer) => (
                <li key={customer.id} className="flex min-w-0 flex-col">
                  <span className="font-medium">{customer.name}</span>
                  <span className="break-all text-muted-foreground">{customer.email}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>
            Redemptions ({redemptions.length})
          </CardTitle>
          <CardDescription>Newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {redemptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No order has used this coupon yet.</p>
          ) : (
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
                {redemptions.map((redemption) => (
                  <TableRow key={redemption.id}>
                    <TableCell className="break-all">
                      {redemption.customer?.email ?? 'Unknown customer'}
                    </TableCell>
                    <TableCell>
                      <Link
                        to={adminOrderPath(redemption.orderId)}
                        className="font-medium underline-offset-4 hover:underline focus-visible:underline"
                        aria-label={`Open order ${orderReference(redemption.orderId)}`}
                      >
                        {orderReference(redemption.orderId)}
                      </Link>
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
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
