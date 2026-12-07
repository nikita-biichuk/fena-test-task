import { OrderLink } from '@/entities/order';
import { TicketSender, TicketStatusBadge, type AdminTicket } from '@/entities/ticket';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';

/** Who sent it, to which address and about which order. A guest's address is only what they typed. */
export function TicketFactsCard({ ticket }: { ticket: AdminTicket }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Ticket
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <TicketStatusBadge status={ticket.status} />
          </dd>
          <dt className="text-muted-foreground">Sender</dt>
          <dd className="min-w-0 break-words">
            <TicketSender customer={ticket.customer} />
          </dd>
          <dt className="text-muted-foreground">Email</dt>
          <dd className="min-w-0 break-all">
            {ticket.email}
            {ticket.customer || ticket.anonymised ? null : (
              <span className="block text-xs text-muted-foreground">email not verified</span>
            )}
          </dd>
          <dt className="text-muted-foreground">Order</dt>
          <dd>
            {ticket.orderId ? (
              <OrderLink orderId={ticket.orderId} />
            ) : (
              <span className="text-muted-foreground">None</span>
            )}
          </dd>
          <dt className="text-muted-foreground">Sent</dt>
          <dd>{formatDateTime(ticket.createdAt)}</dd>
          <dt className="text-muted-foreground">Closed</dt>
          <dd>{ticket.closedAt ? formatDateTime(ticket.closedAt) : 'Not closed'}</dd>
        </dl>
      </CardContent>
    </Card>
  );
}
