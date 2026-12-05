import { commonApiErrorMessage, isApiError } from '@/shared/api';

export function productErrorMessage(error: unknown): string {
  if (isApiError(error, 'PRODUCT_NAME_TAKEN')) return 'Another product already has this name.';
  if (isApiError(error, 'VALIDATION_FAILED')) return error.message;
  return commonApiErrorMessage(error, { notFound: 'This product no longer exists.' });
}
