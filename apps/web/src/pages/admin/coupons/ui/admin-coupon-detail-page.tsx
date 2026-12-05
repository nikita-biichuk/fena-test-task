import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import type { AdminCouponDetail } from '@fena-test-task/shared';
import { AdminDetailFrame, AdminPageHeader } from '@/widgets/admin-layout';
import { routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { CardSkeleton } from '@/shared/ui/skeleton-shapes';
import { adminCouponQueries } from '../api/admin-coupons-queries';
import { AssignCouponForm } from './assign-coupon-form';
import { CouponRedemptions } from './coupon-redemptions';
import { CouponStatusBadge } from './coupon-status-badge';
import { ExpireCouponDialog } from './expire-coupon-dialog';

/** `/admin/coupons/:couponId` */
export function AdminCouponDetailPage() {
  const { couponId = '' } = useParams();
  const query = useQuery(adminCouponQueries.detail(couponId));

  return (
    <AdminDetailFrame
      query={query}
      title="Coupon"
      back={{ to: routePaths.adminCoupons, label: 'All coupons' }}
      skeleton={
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <CardSkeleton lines={4} />
            <CardSkeleton fields={1} />
          </div>
          <CardSkeleton lines={3} />
        </>
      }
      missingText="No coupon has this ID."
      errorText="We could not load this coupon."
    >
      {(detail, back) => <CouponDetail detail={detail} back={back} />}
    </AdminDetailFrame>
  );
}

function CouponDetail({ detail, back }: { detail: AdminCouponDetail; back: React.ReactNode }) {
  const { coupon, customers } = detail;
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

      <CouponRedemptions couponId={coupon.id} />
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
