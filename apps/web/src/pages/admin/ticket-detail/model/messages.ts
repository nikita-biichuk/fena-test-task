import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** What an admin reads when closing or reopening is refused; the page is read again behind it. */
export function ticketActionErrorMessage(error: unknown): string {
  if (isApiError(error, 'TICKET_ALREADY_CLOSED')) {
    return 'This ticket is already closed. The page was refreshed.';
  }
  if (isApiError(error, 'TICKET_NOT_CLOSED')) {
    return 'This ticket is already open. The page was refreshed.';
  }
  if (isApiError(error, 'TICKET_ANONYMISED')) {
    return 'This ticket was anonymised, so it cannot be reopened.';
  }
  return commonApiErrorMessage(error, { notFound: 'This ticket no longer exists.' });
}
