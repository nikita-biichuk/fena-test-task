import { TICKET_CREATE_LIMIT, TICKET_CREATE_WINDOW_MINUTES } from '@fena-test-task/shared';

/** Injection token of the ticket creation limit; tests override it. */
export const TICKET_RATE_LIMITS = Symbol('TICKET_RATE_LIMITS');

export interface TicketRateLimits {
  limit: number;
  windowMs: number;
}

export const DEFAULT_TICKET_RATE_LIMITS: TicketRateLimits = {
  limit: TICKET_CREATE_LIMIT,
  windowMs: TICKET_CREATE_WINDOW_MINUTES * 60_000,
};
