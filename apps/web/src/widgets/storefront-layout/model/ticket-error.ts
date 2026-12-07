import { commonApiErrorMessage, hasFieldErrors, isApiError, serverFieldErrors } from '@/shared/api';
import type { TicketFormErrors } from './ticket-form';

/** What a refused ticket says beside its fields: the server's own field errors, and a refused address. */
export function ticketFieldErrors(error: unknown): TicketFormErrors {
  const fields = serverFieldErrors(error);
  const errors: TicketFormErrors = {};
  if (fields['subject']) errors.subject = fields['subject'];
  if (fields['message']) errors.message = fields['message'];
  if (fields['email']) errors.email = fields['email'];
  if (isApiError(error, 'TICKET_EMAIL_NOT_ALLOWED')) {
    errors.email = 'Use an email address that can receive mail.';
  }
  return errors;
}

/** The message above the form, for a failure no field shows. */
export function ticketErrorMessage(error: unknown): string {
  if (Object.keys(ticketFieldErrors(error)).length > 0 || hasFieldErrors(error)) {
    return 'Check the highlighted fields and send it again.';
  }
  if (isApiError(error, 'TICKET_ORDER_NEEDS_LOGIN'))
    return 'Log in to link an order to your message.';
  if (isApiError(error) && error.status === 404) {
    return 'We could not find that order. Pick another one, or send your message without it.';
  }
  return commonApiErrorMessage(error, {
    sessionEnded: 'Your session ended. Log in again, or send your message with your email address.',
    fallback: 'We could not send your message. Try again in a moment.',
  });
}
