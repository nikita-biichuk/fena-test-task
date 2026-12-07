import { z } from 'zod';

/** The zone the day filters read their days in when a request names none. */
export const DEFAULT_TIME_ZONE = 'UTC';

// The shape of an IANA name with an area (`Europe/London`, `Etc/GMT+5`), or `UTC`. A name with no
// area is refused: `BST` is an alias of another zone in JavaScript and British Summer Time in
// Postgres, and a fixed offset such as `+01:00` has the opposite sign in Postgres.
const AREA_SHAPE = /^[A-Za-z][A-Za-z0-9_-]*(\/[A-Za-z0-9_+-]+)+$/;

/** Whether the runtime knows this IANA time zone (a link such as `Asia/Calcutta` counts). */
export function isKnownTimeZone(name: string): boolean {
  if (name.length > 64) return false;
  if (name !== DEFAULT_TIME_ZONE && !AREA_SHAPE.test(name)) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** An IANA time zone name; the admin day filters read `from` and `to` as whole days in it. */
export const timeZoneSchema = z
  .string()
  .refine(isKnownTimeZone, 'Use an IANA time zone name such as Europe/London.')
  .default(DEFAULT_TIME_ZONE);
