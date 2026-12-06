import { ACCOUNT_SUSPENDED_MESSAGE } from '@fena-test-task/shared';
import {
  NETWORK_ERROR_MESSAGE,
  SERVER_ERROR_MESSAGE,
  isApiError,
  isRateLimited,
  rateLimitedMessage,
} from '@/shared/api';

export function payErrorMessage(error: unknown): string {
  if (isApiError(error, 'ACCOUNT_SUSPENDED')) return ACCOUNT_SUSPENDED_MESSAGE;
  if (isApiError(error, 'ORDER_EXPIRED')) {
    return 'This order expired before the payment went through. You can reorder the items.';
  }
  if (isApiError(error, 'ORDER_ALREADY_PAID')) return 'This order is already paid.';
  if (isApiError(error, 'REQUEST_IN_PROGRESS')) {
    return 'Your payment is already being processed. This page updates by itself.';
  }
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error, 'NETWORK_ERROR')) {
    return `${NETWORK_ERROR_MESSAGE} Pressing the button again never charges twice.`;
  }
  if (isApiError(error) && error.status === 404) {
    return 'We could not find this order. Open it with its private link or log in.';
  }
  return SERVER_ERROR_MESSAGE;
}

export function refundErrorMessage(error: unknown): string {
  if (isApiError(error, 'REFUND_WINDOW_CLOSED')) {
    return 'The refund window for this order has closed, so it can no longer be refunded.';
  }
  if (isApiError(error, 'REFUND_ALREADY_EXISTS')) {
    return 'This order already has a refund request. This page shows where it stands.';
  }
  if (isApiError(error, 'REFUND_ORDER_NOT_PAID')) {
    return 'Only a paid order can be refunded.';
  }
  if (isApiError(error, 'REQUEST_IN_PROGRESS')) {
    return 'Your request is already being processed. This page updates by itself.';
  }
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error, 'NETWORK_ERROR')) {
    return `${NETWORK_ERROR_MESSAGE} Pressing the button again never creates a second request.`;
  }
  if (isApiError(error) && (error.status === 401 || error.status === 403)) {
    return 'Log in with the account that placed this order to request a refund.';
  }
  if (isApiError(error) && error.status === 404) return 'We could not find this order.';
  return SERVER_ERROR_MESSAGE;
}
