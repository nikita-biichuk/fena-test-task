import { z } from 'zod';

/** True for a well formed UUID, so a bad ID in a URL is not found without a database query. */
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** An optional ID filter of an admin list: a well formed UUID, lower cased so one ID is one filter. */
export const idFilter = z
  .guid()
  .transform((value) => value.toLowerCase())
  .optional();
