import type { TicketStatus } from '@fena-test-task/shared';

interface TicketState {
  status: TicketStatus;
  anonymisedAt: Date | null;
}

/** Why a ticket cannot be closed now, or null when it can. */
export function closeRefusal(ticket: TicketState): 'TICKET_ALREADY_CLOSED' | null {
  return ticket.status === 'closed' ? 'TICKET_ALREADY_CLOSED' : null;
}

/** An anonymised ticket has no text or address left, so it stays closed. */
export function reopenRefusal(
  ticket: TicketState,
): 'TICKET_NOT_CLOSED' | 'TICKET_ANONYMISED' | null {
  if (ticket.status !== 'closed') return 'TICKET_NOT_CLOSED';
  return ticket.anonymisedAt ? 'TICKET_ANONYMISED' : null;
}
