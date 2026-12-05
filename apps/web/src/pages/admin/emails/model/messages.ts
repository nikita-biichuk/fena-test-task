import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** The toast text of a failed retry. */
export function retryErrorMessage(error: unknown): string {
  if (isApiError(error, 'CONFLICT')) {
    return 'This email is not failed any more, so there was nothing to retry. The list was refreshed.';
  }
  return commonApiErrorMessage(error, {
    notFound: 'This email no longer exists.',
    fallback: 'The retry did not go through. Try again in a moment.',
  });
}
