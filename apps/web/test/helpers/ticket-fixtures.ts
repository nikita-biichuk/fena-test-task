import type {
  AdminTicket,
  AdminTicketListResponse,
  AdminTicketSummary,
} from '@fena-test-task/shared';
import { ok, type FakeResponse } from './api';

const AT = '2026-12-04T10:00:00.000Z';

export const TICKET_ID = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';

/** An open ticket from a guest, unless overridden. */
export const ticketOf = (overrides: Partial<AdminTicket> = {}): AdminTicket => ({
  id: TICKET_ID,
  reference: 'T-3F2A9C1B',
  subject: 'Where is my parcel?',
  message: 'It has been a week.\nPlease <b>help</b>.',
  email: 'guest@example.com',
  status: 'open',
  customer: null,
  orderId: null,
  createdAt: AT,
  closedAt: null,
  updatedAt: AT,
  anonymised: false,
  ...overrides,
});

/** The list row of a ticket. */
export const ticketRow = (overrides: Partial<AdminTicketSummary> = {}): AdminTicketSummary => {
  const {
    id,
    reference,
    subject,
    email,
    status,
    customer,
    orderId,
    createdAt,
    closedAt,
    anonymised,
  } = ticketOf(overrides);
  return {
    id,
    reference,
    subject,
    email,
    status,
    customer,
    orderId,
    createdAt,
    closedAt,
    anonymised,
  };
};

/** The ticket list answer for these rows, one page. */
export const ticketPage = (rows: AdminTicketSummary[]): FakeResponse =>
  ok({ items: rows, nextCursor: null, prevCursor: null } satisfies AdminTicketListResponse);
