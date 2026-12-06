import { createColumnHelper } from '@tanstack/react-table';
import type { AdminCoupon, ProductCategory } from '@fena-test-task/shared';
import { CouponLink } from '@/entities/coupon';
import { PRODUCT_CATEGORY_LABELS, adminLinks } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { CountLink } from '@/shared/ui/text-link';
import { DateTime } from '@/shared/ui/date-time';
import { CouponStatusBadge } from './coupon-status-badge';

const column = createColumnHelper<AdminCoupon>();

export const COUPON_COLUMNS = [
  column.accessor('code', {
    header: 'Code',
    enableSorting: true,
    cell: (info) => <CouponLink couponId={info.row.original.id} code={info.getValue()} />,
  }),
  column.accessor('discountPercentage', {
    header: 'Discount',
    enableSorting: true,
    cell: (info) => <span className="tabular-nums">{info.getValue()}%</span>,
  }),
  column.accessor('category', {
    header: 'Applies to',
    cell: (info) =>
      info.getValue() ? PRODUCT_CATEGORY_LABELS[info.getValue() as ProductCategory] : 'All items',
  }),
  column.accessor('expired', {
    header: 'Status',
    cell: (info) => <CouponStatusBadge expired={info.getValue()} />,
  }),
  column.accessor('expiresAt', {
    header: 'Expires',
    enableSorting: true,
    cell: (info) =>
      info.getValue() ? (
        <DateTime value={info.getValue() ?? ''} />
      ) : (
        <span className="text-muted-foreground">Never</span>
      ),
  }),
  column.accessor('assignedCount', {
    header: 'Customers',
    cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
  }),
  column.display({
    id: 'usage',
    header: 'Used',
    cell: (info) => {
      const { redemptions, maxRedemptions } = info.row.original;
      const used = redemptions.consumed + redemptions.reserved;
      return (
        <span className="tabular-nums">
          <CountLink
            count={used}
            to={adminLinks.orders({ couponId: info.row.original.id })}
            label={`${pluralize(used, 'order')} that used or hold coupon ${info.row.original.code}`}
          />
          {maxRedemptions === null ? ' (no limit)' : ` of ${maxRedemptions}`}
        </span>
      );
    },
  }),
  column.accessor('createdAt', {
    header: 'Created',
    enableSorting: true,
    cell: (info) => <DateTime value={info.getValue()} />,
  }),
];
