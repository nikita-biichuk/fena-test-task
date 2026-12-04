import { useMemo } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { formatMoney } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { AdminRefundStatusBadge, REFUND_FAILURE_LABELS, type AdminRefund } from '@/entities/refund';
import { formatAge, formatDateTime } from '@/shared/lib/format-date';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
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

/**
 * The refunds queue as a table (TanStack Table over the page the server sent). Pagination and the
 * filter live on the server, so the table only renders the rows it is given.
 */
export function RefundsTable({ refunds }: { refunds: readonly AdminRefund[] }) {
  // TanStack Table returns functions the React Compiler cannot memoize, so this component opts out.
  'use no memo';

  const columns = useMemo(
    () => [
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
    ],
    [],
  );
  const data = useMemo(() => [...refunds], [refunds]);
  // eslint-disable-next-line react-hooks/incompatible-library -- the component opts out of memoizing above
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel() });

  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10">
      <Table className="min-w-[56rem]" aria-label="Refund requests">
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => (
                <TableHead key={header.id} scope="col" className="px-3">
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} className="align-top">
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className="px-3 py-3 align-top">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
