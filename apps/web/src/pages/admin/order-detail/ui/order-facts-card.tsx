import { CustomerLink } from '@/entities/customer';
import { COUNTRY_LABELS, adminCouponPath } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { TextLink } from '@/shared/ui/text-link';
import type { AdminOrderDetail } from '@fena-test-task/shared';

export function OrderFactsCard({ detail }: { detail: AdminOrderDetail }) {
  const { order, customer } = detail;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Order
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Customer</dt>
          <dd className="min-w-0 break-words">
            {customer ? (
              <CustomerLink customerId={customer.id} text={customer.name} />
            ) : (
              'Unknown customer'
            )}
            <br />
            {/* The email stored on the order when it was placed. */}
            <span className="text-muted-foreground">{order.email}</span>
          </dd>
          <dt className="text-muted-foreground">Delivery</dt>
          <dd>{COUNTRY_LABELS[order.country]}</dd>
          <dt className="text-muted-foreground">Currency</dt>
          <dd>{order.currency}</dd>
          <dt className="text-muted-foreground">VAT rate</dt>
          <dd>{order.vatRatePercent}%</dd>
          <dt className="text-muted-foreground">Coupon</dt>
          <dd>
            {order.coupon ? (
              <>
                {detail.couponId ? (
                  <TextLink
                    to={adminCouponPath(detail.couponId)}
                    label={`Open coupon ${order.coupon.code}`}
                    className="font-mono"
                  >
                    {order.coupon.code}
                  </TextLink>
                ) : (
                  order.coupon.code
                )}{' '}
                ({order.coupon.discountPercentage}%)
              </>
            ) : (
              'None'
            )}
          </dd>
          <dt className="text-muted-foreground">Expires</dt>
          <dd>{formatDateTime(order.expiresAt)}</dd>
          <dt className="text-muted-foreground">Paid</dt>
          <dd>{detail.paidAt ? formatDateTime(detail.paidAt) : 'Not paid'}</dd>
        </dl>
      </CardContent>
    </Card>
  );
}
