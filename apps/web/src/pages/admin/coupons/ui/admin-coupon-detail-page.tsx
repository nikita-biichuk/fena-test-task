import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import type { AdminCoupon, AdminCouponDetail } from '@fena-test-task/shared';
import { CustomerLink } from '@/entities/customer';
import { AdminDetailFrame, AdminPageHeader } from '@/widgets/admin-layout';
import { adminLinks, routePaths } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { StatusDot, type StatusTone } from '@/shared/ui/status-tone';
import { CountLink } from '@/shared/ui/text-link';
import { adminCouponQueries } from '../api/admin-coupons-queries';
import { AssignCouponForm } from './assign-coupon-form';
import { CouponRedemptions } from './coupon-redemptions';
import { CouponSkeleton } from './coupon-skeleton';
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
      skeleton={<CouponSkeleton />}
      missingText="No coupon has this ID."
      errorText="We could not load this coupon."
    >
      {(detail, back) => <CouponDetail detail={detail} back={back} />}
    </AdminDetailFrame>
  );
}

function CouponDetail({ detail, back }: { detail: AdminCouponDetail; back: React.ReactNode }) {
  const { coupon, customers } = detail;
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
        <CouponUsageCard coupon={coupon} />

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

      <CouponHoldersCard coupon={coupon} customers={customers} />

      <CouponRedemptions couponId={coupon.id} />
    </div>
  );
}

function CouponUsageCard({ coupon }: { coupon: AdminCoupon }) {
  const used = coupon.redemptions.consumed + coupon.redemptions.reserved;
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Usage
        </CardTitle>
        <CardDescription>
          Held and used count against the limit. A redemption is given back when its order expires.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
          <Stat
            label="Used"
            tone="success"
            value={coupon.redemptions.consumed}
            to={adminLinks.orders({ couponId: coupon.id })}
            linkLabel={`${pluralize(coupon.redemptions.consumed, 'order')} that used coupon ${coupon.code}`}
          />
          <Stat
            label="Held by pending orders"
            tone="warning"
            value={coupon.redemptions.reserved}
            to={adminLinks.orders({ couponId: coupon.id, status: 'pending' })}
            linkLabel={`${pluralize(coupon.redemptions.reserved, 'pending order')} holding coupon ${coupon.code}`}
          />
          <Stat label="Given back" tone="neutral" value={coupon.redemptions.released} />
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
  );
}

function CouponHoldersCard({
  coupon,
  customers,
}: {
  coupon: AdminCoupon;
  customers: AdminCouponDetail['customers'];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Customers who hold it ({coupon.assignedCount})
        </CardTitle>
        {customers.length < coupon.assignedCount ? (
          <CardDescription>Showing the {customers.length} most recently assigned.</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent>
        {customers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody holds this coupon yet.</p>
        ) : (
          <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {customers.map((customer) => (
              <li key={customer.id} className="flex min-w-0 flex-col">
                <CustomerLink customerId={customer.id} text={customer.name} className="w-fit" />
                <span className="break-all text-muted-foreground">{customer.email}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

interface StatProps {
  label: string;
  tone: StatusTone;
  value: number;
  /** Where the number leads, with the name that says so; a figure with no link is plain text. */
  to?: string;
  linkLabel?: string;
}

function Stat({ label, tone, value, to, linkLabel }: StatProps) {
  return (
    <div className="flex flex-col">
      <dt className="flex items-center gap-1.5 text-muted-foreground">
        <StatusDot tone={tone} />
        {label}
      </dt>
      <dd className="text-2xl font-semibold tabular-nums">
        {to && linkLabel ? <CountLink count={value} to={to} label={linkLabel} /> : value}
      </dd>
    </div>
  );
}
