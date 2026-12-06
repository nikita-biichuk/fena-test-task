import { createColumnHelper } from '@tanstack/react-table';
import { formatMoney, type AdminOrderListItem } from '@fena-test-task/shared';
import { CustomerLink } from '@/entities/customer';
import { OrderLink, OrderStatusBadge } from '@/entities/order';
import { DateTime } from '@/shared/ui/date-time';

const column = createColumnHelper<AdminOrderListItem>();

export const ORDER_COLUMNS = [
  column.accessor('id', {
    header: 'Order',
    cell: (info) => <OrderLink orderId={info.getValue()} />,
  }),
  column.accessor('customerEmail', {
    header: 'Customer email',
    cell: (info) => (
      <CustomerLink
        customerId={info.row.original.customerId}
        text={info.getValue()}
        className="break-all"
      />
    ),
  }),
  column.accessor('status', {
    header: 'Status',
    enableSorting: true,
    cell: (info) => <OrderStatusBadge status={info.getValue()} />,
  }),
  column.accessor('currency', { header: 'Currency', enableSorting: true }),
  column.accessor('totalMinor', {
    header: 'Total',
    enableSorting: true,
    cell: (info) => (
      <span className="font-medium tabular-nums">
        {formatMoney(info.getValue(), info.row.original.currency)}
      </span>
    ),
  }),
  column.accessor('itemCount', { header: 'Items', cell: (info) => info.getValue() }),
  column.accessor('createdAt', {
    header: 'Created',
    enableSorting: true,
    cell: (info) => <DateTime value={info.getValue()} />,
  }),
];
