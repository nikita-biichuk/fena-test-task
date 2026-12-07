/** Tickets module: the support ticket route, and the admin's list, close and reopen. */
export { TicketsModule } from './tickets.module';
/** The repository and anonymisation without HTTP, guards or Redis, loaded by the account deletion and the maintenance sweeper. */
export { TicketsCoreModule } from './tickets-core.module';
/** What an admin does with tickets: list, read, count open, close and reopen. */
export { TicketsAdminService } from './tickets-admin.service';
/** Removes the personal data of tickets for an account deletion and for the retention sweep. */
export { TicketAnonymisationService } from './ticket-anonymisation.service';
/** Injection token of the ticket creation limit; tests override it. */
export { TICKET_RATE_LIMITS } from './tickets.limits';
/** The numbers of the ticket creation limit. */
export type { TicketRateLimits } from './tickets.limits';
