import { ticketReference, type AdminTicket, type AdminTicketSummary } from '@fena-test-task/shared';
import type { SupportTicketRow } from './tickets.schema';

/** The sender's name, when the ticket was sent logged in and the customer row is still there. */
export interface TicketSender {
  id: string;
  name: string;
}

export function toAdminTicketSummary(
  row: SupportTicketRow,
  sender: TicketSender | undefined,
): AdminTicketSummary {
  return {
    id: row.id,
    reference: ticketReference(row.id),
    subject: row.subject,
    email: row.email,
    status: row.status,
    customer: row.customerId
      ? { id: row.customerId, name: sender?.name ?? 'Unknown customer' }
      : null,
    orderId: row.orderId,
    createdAt: row.createdAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
    anonymised: row.anonymisedAt !== null,
  };
}

export function toAdminTicket(
  row: SupportTicketRow,
  sender: TicketSender | undefined,
): AdminTicket {
  return {
    ...toAdminTicketSummary(row, sender),
    message: row.message,
    updatedAt: row.updatedAt.toISOString(),
  };
}
