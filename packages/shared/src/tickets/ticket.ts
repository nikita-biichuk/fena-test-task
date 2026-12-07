import { z } from 'zod';
import { customerEmailText } from '../catalog/customer';
import { cursorQueryShape, listPageSchema } from '../common/paging';
import { orderReference } from '../orders/order';

/** Where a support ticket stands: waiting for an answer, or closed. */
export const TICKET_STATUSES = ['open', 'closed'] as const;

/** One ticket status. */
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Longest ticket subject. */
export const TICKET_SUBJECT_MAX_LENGTH = 120;

/** Longest ticket message. */
export const TICKET_MESSAGE_MAX_LENGTH = 2000;

/** Tickets one client (the session, else the IP) may send in `TICKET_CREATE_WINDOW_MINUTES`. */
export const TICKET_CREATE_LIMIT = 5;

/** The window of `TICKET_CREATE_LIMIT`, in minutes. */
export const TICKET_CREATE_WINDOW_MINUTES = 60;

/** A short readable ticket number: `T-` and the first 8 characters of its ID, like an order reference. */
export function ticketReference(ticketId: string): string {
  return `T-${orderReference(ticketId)}`;
}

/** Stable error codes of the support tickets. Web and tests depend on them. */
export const TICKET_ERROR_CODES = [
  'TICKET_ALREADY_CLOSED',
  'TICKET_NOT_CLOSED',
  'TICKET_ANONYMISED',
  'TICKET_EMAIL_NOT_ALLOWED',
  'TICKET_ORDER_NEEDS_LOGIN',
] as const;

/** One error code of the support tickets. */
export type TicketErrorCode = (typeof TICKET_ERROR_CODES)[number];

/**
 * Body of a new ticket. A logged in sender's email comes from the session and a sent one is
 * ignored; a guest must give one. Only a logged in sender may link an order.
 */
export const createTicketRequestSchema = z.strictObject({
  subject: z.string().trim().min(1).max(TICKET_SUBJECT_MAX_LENGTH),
  message: z.string().trim().min(1).max(TICKET_MESSAGE_MAX_LENGTH),
  email: customerEmailText.pipe(z.email()).optional(),
  orderId: z.guid().optional(),
});

/** Type of the new ticket body. */
export type CreateTicketRequest = z.infer<typeof createTicketRequestSchema>;

/** Answer of a new ticket: only its number, since a ticket is never read back by its sender. */
export const createTicketResponseSchema = z.object({ reference: z.string() });

/** Type of the new ticket answer. */
export type CreateTicketResponse = z.infer<typeof createTicketResponseSchema>;

/** The status filter of the admin list: one status, or every ticket. */
export const ADMIN_TICKET_FILTERS = ['open', 'closed', 'all'] as const;

/** One value of the admin list status filter. */
export type AdminTicketFilter = (typeof ADMIN_TICKET_FILTERS)[number];

/** Query of the admin ticket list: a status (open by default) and the cursor members. */
export const adminTicketListQuerySchema = z.object({
  status: z.enum(ADMIN_TICKET_FILTERS).default('open'),
  ...cursorQueryShape,
});

/** Type of the admin ticket list query, after defaults. */
export type AdminTicketListQuery = z.infer<typeof adminTicketListQuerySchema>;

/** One ticket in the admin list; `customer` is set only when the sender was logged in. */
export const adminTicketSummarySchema = z.object({
  id: z.string(),
  reference: z.string(),
  subject: z.string(),
  email: z.string(),
  status: z.enum(TICKET_STATUSES),
  customer: z.object({ id: z.string(), name: z.string() }).nullable(),
  orderId: z.string().nullable(),
  createdAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
  anonymised: z.boolean(),
});

/** Type of one ticket in the admin list. */
export type AdminTicketSummary = z.infer<typeof adminTicketSummarySchema>;

/** One ticket for the admin detail page: the list fields plus the message, shown as plain text. */
export const adminTicketSchema = adminTicketSummarySchema.extend({
  message: z.string(),
  updatedAt: z.iso.datetime(),
});

/** Type of one ticket for the admin detail page. */
export type AdminTicket = z.infer<typeof adminTicketSchema>;

/** Answer of the admin ticket list. */
export const adminTicketListResponseSchema = listPageSchema(adminTicketSummarySchema);

/** Type of the admin ticket list answer. */
export type AdminTicketListResponse = z.infer<typeof adminTicketListResponseSchema>;

/** Answer of reading, closing or reopening one ticket. */
export const adminTicketResponseSchema = z.object({ ticket: adminTicketSchema });

/** Type of the answer of one ticket. */
export type AdminTicketResponse = z.infer<typeof adminTicketResponseSchema>;

/** How many tickets wait for an answer, for the nav badge and the dashboard. */
export const adminTicketCountsSchema = z.object({ open: z.number().int().min(0) });

/** Type of the open ticket count. */
export type AdminTicketCounts = z.infer<typeof adminTicketCountsSchema>;
