import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { ticketQueries, type AdminTicket } from '@/entities/ticket';
import { AdminDetailFrame, AdminPageHeader } from '@/widgets/admin-layout';
import { routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { ReplyButton, StatusButton } from './ticket-actions';
import { TicketFactsCard } from './ticket-facts-card';
import { TicketSkeleton } from './ticket-skeleton';

/** `/admin/tickets/:ticketId`: the message is plain text with its line breaks and never rendered as HTML. */
export function AdminTicketDetailPage() {
  const { ticketId = '' } = useParams();
  const query = useQuery(ticketQueries.detail(ticketId));

  return (
    <AdminDetailFrame
      query={query}
      title="Ticket"
      back={{ to: routePaths.adminTickets, label: 'All tickets' }}
      skeleton={<TicketSkeleton />}
      missingText="No ticket has this ID. It may have been mistyped."
      errorText="We could not load this ticket."
    >
      {({ ticket }, back) => <TicketDetail ticket={ticket} back={back} />}
    </AdminDetailFrame>
  );
}

function TicketDetail({ ticket, back }: { ticket: AdminTicket; back: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={`Ticket ${ticket.reference}`}
        description={`Sent ${formatDateTime(ticket.createdAt)}`}
        actions={
          <>
            {back}
            <StatusButton ticket={ticket} />
            <ReplyButton ticket={ticket} />
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2} className="break-words">
              {ticket.subject}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="max-w-prose text-sm leading-relaxed break-words whitespace-pre-wrap">
              {ticket.message}
            </p>
          </CardContent>
        </Card>
        <TicketFactsCard ticket={ticket} />
      </div>
    </div>
  );
}
