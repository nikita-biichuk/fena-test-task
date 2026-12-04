import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** What to tell an admin when a product edit did not go through. */
export function productErrorMessage(error: unknown): string {
  if (isApiError(error, 'PRODUCT_NAME_TAKEN')) return 'Another product already has this name.';
  if (isApiError(error) && error.status === 404) return 'This product no longer exists.';
  if (isApiError(error, 'VALIDATION_FAILED')) return error.message;
  return commonApiErrorMessage(error);
}
