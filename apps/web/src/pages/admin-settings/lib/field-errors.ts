import { isApiError } from '@/shared/api';

/**
 * The field errors of a 400 from the server: a map from the dotted path of the field (such as
 * `vatRates.GB`) to its message. Empty for any other error.
 */
export function serverFieldErrors(error: unknown): Record<string, string> {
  if (!isApiError(error, 'VALIDATION_FAILED')) return {};
  const list = error.body['errors'];
  if (!Array.isArray(list)) return {};
  const found: Record<string, string> = {};
  for (const item of list as { path?: unknown; message?: unknown }[]) {
    if (
      typeof item.path === 'string' &&
      typeof item.message === 'string' &&
      !(item.path in found)
    ) {
      found[item.path] = item.message;
    }
  }
  return found;
}
