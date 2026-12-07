import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

/** `in (...)` over string literals. CHECK constraints need literals, so call it only with constant lists. */
export function inList(column: AnyColumn, values: readonly string[]): SQL {
  const literals = values.map((value) => sql.raw(`'${value.replaceAll("'", "''")}'`));
  return sql`${column} in (${sql.join(literals, sql`, `)})`;
}

/**
 * Turns calendar days of one time zone into a half open range, so `2026-12-04` ends before the
 * midnight that starts 5 December there. The day is added in the date domain and only then placed
 * in the zone, so a 23 or 25 hour day around a clock change is still one day. The bounds are
 * constants for the statement, so the column's index stays usable.
 */
export function dayRange(
  column: AnyColumn,
  from: string | undefined,
  to: string | undefined,
  timeZone: string,
): SQL[] {
  const conditions: SQL[] = [];
  if (from) {
    conditions.push(sql`${column} >= (${from}::date)::timestamp at time zone ${timeZone}::text`);
  }
  if (to) {
    conditions.push(sql`${column} < ((${to}::date + 1)::timestamp at time zone ${timeZone}::text)`);
  }
  return conditions;
}

/** `null` means all time and gives no condition. */
export function withinLastDays(column: AnyColumn, days: number | null): SQL | undefined {
  return days === null ? undefined : sql`${column} >= now() - make_interval(days => ${days})`;
}

export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

export function startsWithPattern(text: string): string {
  return `${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** Also true when the driver wraps the error. */
export function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown; cause?: { code?: unknown } } | null) ?? {};
  return code.code === '23505' || code.cause?.code === '23505';
}

/** Condition for a timestamp more than N days before the database clock (a NULL never matches). */
export function olderThanDays(column: AnyColumn, days: number): SQL {
  return sql`${column} < now() - make_interval(days => ${days})`;
}
