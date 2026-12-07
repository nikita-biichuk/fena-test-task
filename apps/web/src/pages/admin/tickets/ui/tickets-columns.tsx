import { createColumnHelper } from '@tanstack/react-table';
import { Link } from 'react-router';
import { adminTicketPath } from '@/shared/config';
import { OrderLink } from '@/entities/order';
import { TicketSender, TicketStatusBadge, type AdminTicketSummary } from '@/entities/ticket';
import { formatAge, formatDateTime } from '@/shared/lib/time';
import { DataTable } from '@/shared/ui/data-table';

const column = createColumnHelper<AdminTicketSummary>();

/** The ticket list columns; the loading state prints their titles. */
export const TICKET_COLUMNS = [
  column.accessor('reference', {
    header: 'Ticket',
    cell: (info) => (
      <Link
        to={adminTicketPath(info.row.original.id)}
        aria-label={`Open ticket ${info.getValue()}`}
        className="rounded-sm py-1.5 font-mono text-sm font-medium text-primary-indicator underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:ring-3 focus-visible:ring-ring"
      >
        {info.getValue()}
      </Link>
    ),
  }),
  column.accessor('subject', {
    header: 'Subject',
    cell: (info) => <span className="block max-w-xs min-w-40 break-words">{info.getValue()}</span>,
  }),
  column.display({
    id: 'sender',
    header: 'Sender',
    cell: (info) => <TicketSender customer={info.row.original.customer} />,
  }),
  column.accessor('email', {
    header: 'Email',
    cell: (info) => <span className="break-all">{info.getValue()}</span>,
  }),
  column.accessor('orderId', {
    header: 'Order',
    cell: (info) => {
      const orderId = info.getValue();
      return orderId ? (
        <OrderLink orderId={orderId} />
      ) : (
        <span className="text-muted-foreground">None</span>
      );
    },
  }),
  column.accessor('createdAt', {
    header: 'Sent',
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
    cell: (info) => <TicketStatusBadge status={info.getValue()} />,
  }),
];

export function TicketsTable({ tickets }: { tickets: readonly AdminTicketSummary[] }) {
  return (
    <DataTable
      label="Support tickets"
      columns={TICKET_COLUMNS}
      data={tickets}
      minWidth="56rem"
      stackOnPhone
    />
  );
}
