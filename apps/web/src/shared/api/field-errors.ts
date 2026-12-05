import { isApiError } from './api-error';

/** Maps the dotted path of a field (such as `vatRates.GB`) to its message. */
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

/** Whether the server named a field (one of `fields` when given), so the form shows it there. */
export function hasFieldErrors(error: unknown, fields?: readonly string[]): boolean {
  const paths = Object.keys(serverFieldErrors(error));
  return fields ? paths.some((path) => fields.includes(path)) : paths.length > 0;
}
