import { CircleCheckIcon, MailIcon, RotateCcwIcon } from 'lucide-react';
import type { AdminTicket } from '@/entities/ticket';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { useTicketAction } from '../api/ticket-status-mutation';
import { replyMailto } from '../lib/reply-mailto';

/** Reply opens the admin's own mail client; the app stores no replies. An anonymised ticket has no address to write to. */
export function ReplyButton({ ticket }: { ticket: AdminTicket }) {
  if (ticket.anonymised) {
    return (
      <Button type="button" size="sm" disabled>
        <MailIcon aria-hidden="true" />
        Reply by email
      </Button>
    );
  }
  return (
    <Button asChild size="sm">
      <a href={replyMailto(ticket.email, ticket.reference, ticket.subject)}>
        <MailIcon aria-hidden="true" />
        Reply by email
      </a>
    </Button>
  );
}

/** Close while open, Reopen while closed; an anonymised ticket stays closed. */
export function StatusButton({ ticket }: { ticket: AdminTicket }) {
  const closing = ticket.status === 'open';
  const mutation = useTicketAction(ticket.id, closing ? 'close' : 'reopen');
  const Icon = closing ? CircleCheckIcon : RotateCcwIcon;
  return (
    <Button
      type="button"
      size="sm"
      variant={closing ? 'success-soft' : 'outline'}
      disabled={mutation.isPending || ticket.anonymised}
      onClick={() => mutation.mutate()}
    >
      {mutation.isPending ? <Spinner /> : <Icon aria-hidden="true" />}
      {closing ? 'Close ticket' : 'Reopen ticket'}
    </Button>
  );
}
