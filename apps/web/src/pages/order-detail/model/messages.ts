import { isApiError } from '@/shared/api';

/** What to tell someone when paying failed before the provider answered. */
export function payErrorMessage(error: unknown): string {
  if (isApiError(error, 'ORDER_EXPIRED')) {
    return 'This order expired before the payment went through. You can reorder the items.';
  }
  if (isApiError(error, 'ORDER_ALREADY_PAID')) return 'This order is already paid.';
  if (isApiError(error, 'REQUEST_IN_PROGRESS')) {
    return 'Your payment is already being processed. This page updates by itself.';
  }
  if (isApiError(error, 'RATE_LIMITED')) {
    return error.retryAfterSeconds
      ? `Too many payment attempts. Try again in ${error.retryAfterSeconds} seconds.`
      : 'Too many payment attempts. Try again in a minute.';
  }
  if (isApiError(error, 'NETWORK_ERROR')) {
    return 'We could not reach the server. Check your connection and try again. Pressing the button again never charges twice.';
  }
  if (isApiError(error) && error.status === 404) {
    return 'We could not find this order. Open it with its private link or log in.';
  }
  return 'Something went wrong on our side. Try again in a moment.';
}
