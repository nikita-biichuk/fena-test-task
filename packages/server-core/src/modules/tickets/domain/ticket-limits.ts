/** Tickets one client (the session, else the IP) may send in `TICKET_CREATE_WINDOW_MINUTES`. */
export const TICKET_CREATE_LIMIT = 5;

/** The window of `TICKET_CREATE_LIMIT`, in minutes. */
export const TICKET_CREATE_WINDOW_MINUTES = 60;

/** Confirmation emails one address may get in `TICKET_EMAIL_WINDOW_MINUTES`; the ticket is saved either way. */
export const TICKET_EMAILS_PER_ADDRESS = 3;

export const TICKET_EMAIL_WINDOW_MINUTES = 60;

/** `sentInWindow` counts the confirmations already queued to the address, not this one. */
export function mayQueueConfirmation(sentInWindow: number): boolean {
  return sentInWindow < TICKET_EMAILS_PER_ADDRESS;
}
