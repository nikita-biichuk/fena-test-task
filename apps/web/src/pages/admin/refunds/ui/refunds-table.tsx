import { createColumnHelper } from '@tanstack/react-table';
import { formatMoney } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { AdminRefundStatusBadge, REFUND_FAILURE_LABELS, type AdminRefund } from '@/entities/refund';
import { formatAge, formatDateTime } from '@/shared/lib/format-date';
import { DataTable } from '@/shared/ui/data-table';
import { RefundActions } from './refund-actions';

const column = createColumnHelper<AdminRefund>();

/** The small second line of the status cell: why it failed, or what was simulated, or the rejection. */
function statusDetail(refund: AdminRefund): string | null {
  if (refund.status === 'refund_failed' && refund.failureReason) {
    return `${REFUND_FAILURE_LABELS[refund.failureReason]} (attempt ${refund.attempts})`;
  }
  if (refund.status === 'rejected' && refund.rejectionReason) {
    return `Reason: ${refund.rejectionReason}`;
  }
  if (refund.attempts > 1) return `Attempt ${refund.attempts}`;
  return null;
}

const columns = [
  column.accessor('orderId', {
    header: 'Order',
    cell: (info) => <span className="font-medium">{orderReference(info.getValue())}</span>,
  }),
  column.display({
    id: 'customer',
    header: 'Customer',
    cell: (info) => (
      <div className="flex min-w-48 flex-col">
        <span>{info.row.original.customer.name}</span>
        <span className="text-xs break-words text-muted-foreground">
          {info.row.original.customer.email}
        </span>
      </div>
    ),
  }),
  column.accessor('amountMinor', {
    header: 'Amount',
    cell: (info) => (
      <span className="font-semibold tabular-nums">
        {formatMoney(info.getValue(), info.row.original.currency)}
      </span>
    ),
  }),
  column.accessor('requestedAt', {
    header: 'Age',
    cell: (info) => (
      <time
        dateTime={info.getValue()}
        title={formatDateTime(info.getValue())}
        className="whitespace-nowrap tabular-nums"
      >
        {formatAge(info.getValue())}
      </time>
    ),
  }),
  column.accessor('status', {
    header: 'Status',
    cell: (info) => {
      const detail = statusDetail(info.row.original);
      return (
        <div className="flex flex-col items-start gap-1">
          <AdminRefundStatusBadge status={info.getValue()} />
          {detail ? <span className="text-xs text-muted-foreground">{detail}</span> : null}
        </div>
      );
    },
  }),
  column.display({
    id: 'actions',
    header: 'Actions',
    cell: (info) => <RefundActions refund={info.row.original} />,
  }),
];

/**
 * The refunds queue as a table (the shared `DataTable` over the page the server sent). Pagination
 * and the filter live on the server, so the table only renders the rows it is given.
 */
export function RefundsTable({ refunds }: { refunds: readonly AdminRefund[] }) {
  return <DataTable label="Refund requests" columns={columns} data={refunds} minWidth="56rem" />;
}
