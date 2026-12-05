import { createColumnHelper } from '@tanstack/react-table';
import { formatMoney, type AdminPaymentAttempt } from '@fena-test-task/shared';
import { OrderLink } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge } from '@/entities/payment';
import { DateTime } from '@/shared/ui/date-time';

const column = createColumnHelper<AdminPaymentAttempt>();

/** The columns of the transactions table. */
export const TRANSACTION_COLUMNS = [
  column.accessor('createdAt', {
    header: 'Time',
    enableSorting: true,
    cell: (info) => <DateTime value={info.getValue()} />,
  }),
  column.accessor('orderId', {
    header: 'Order',
    cell: (info) => <OrderLink orderId={info.getValue()} />,
  }),
  column.display({
    id: 'customer',
    header: 'Customer',
    cell: (info) => (
      <span className="break-all">{info.row.original.customer?.email ?? 'Unknown customer'}</span>
    ),
  }),
  column.accessor('amountMinor', {
    header: 'Amount',
    enableSorting: true,
    cell: (info) => (
      <span className="font-medium tabular-nums">
        {formatMoney(info.getValue(), info.row.original.currency)}
      </span>
    ),
  }),
  column.accessor('outcome', {
    header: 'Outcome',
    enableSorting: true,
    cell: (info) => (
      <div className="flex flex-col items-start gap-1">
        <PaymentOutcomeBadge outcome={info.getValue()} />
        {info.row.original.reason ? (
          <span className="text-xs text-muted-foreground">
            {PAYMENT_FAILURE_LABELS[info.row.original.reason]}
          </span>
        ) : null}
      </div>
    ),
  }),
  column.accessor('providerReference', {
    header: 'Provider reference',
    cell: (info) => (
      <span className="font-mono text-xs break-all text-muted-foreground">
        {info.getValue() ?? '—'}
      </span>
    ),
  }),
];
