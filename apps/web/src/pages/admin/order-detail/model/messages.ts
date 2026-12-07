import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** What an admin reads when an order action is refused; the page is read again behind it. */
export function orderActionErrorMessage(error: unknown): string {
  if (isApiError(error, 'ORDER_NOT_PENDING')) {
    return 'This order is no longer waiting for payment, so it cannot be expired. The page was refreshed.';
  }
  if (isApiError(error, 'ORDER_NOT_PAID')) {
    return 'This order is not paid, so there is no confirmation to send.';
  }
  if (isApiError(error, 'EMAIL_RECIPIENT_DELETED')) {
    return 'The customer deleted their account, so the email cannot be sent.';
  }
  if (isApiError(error, 'REFUND_ALREADY_EXISTS')) {
    return 'A refund was already asked for this order. The page was refreshed.';
  }
  if (isApiError(error, 'REFUND_ORDER_NOT_PAID')) {
    return 'Only a paid order can be refunded.';
  }
  if (isApiError(error, 'REFUND_WINDOW_CLOSED')) {
    return 'The refund window of this order has closed.';
  }
  return commonApiErrorMessage(error, { notFound: 'This order no longer exists.' });
}
