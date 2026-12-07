import type { AdminCouponRedemption } from '@fena-test-task/shared';
import { CustomerLink } from '@/entities/customer';
import { OrderLink } from '@/entities/order';
import { formatDateTime } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

const REDEMPTION_LABELS = {
  reserved: 'Held by a pending order',
  consumed: 'Used',
  released: 'Given back',
} as const;

/** One page of the redemptions of a coupon. */
export function RedemptionsTable({ items }: { items: AdminCouponRedemption[] }) {
  return (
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
        {items.map((redemption) => (
          <TableRow key={redemption.id}>
            <TableCell className="break-all">
              {redemption.customer ? (
                <CustomerLink
                  customerId={redemption.customer.id}
                  text={redemption.customer.email}
                />
              ) : (
                'Unknown customer'
              )}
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
              <time dateTime={redemption.createdAt}>{formatDateTime(redemption.createdAt)}</time>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
