import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

/** `column IN ('a', 'b')` for a fixed list of known string values, for CHECK constraints. */
export function inList(column: AnyColumn, values: readonly string[]): SQL {
  const literals = values.map((value) => sql.raw(`'${value.replaceAll("'", "''")}'`));
  return sql`${column} in (${sql.join(literals, sql`, `)})`;
}

/**
 * Conditions that keep a timestamp column between two calendar days, both inclusive. Days are
 * read in UTC (`2026-12-04` covers 4 December 00:00 up to, not including, 5 December 00:00 UTC).
 * Either end may be left out. Spread the result into `and(...)`.
 */
export function dayRange(
  column: AnyColumn,
  from: string | undefined,
  to: string | undefined,
): SQL[] {
  const conditions: SQL[] = [];
  if (from) conditions.push(sql`${column} >= (${from}::date)::timestamp at time zone 'UTC'`);
  if (to) {
    conditions.push(sql`${column} < ((${to}::date + 1)::timestamp at time zone 'UTC')`);
  }
  return conditions;
}

/**
 * Keeps rows whose timestamp column is within the last `days` days, counted back from the database
 * clock's now. `null` means all time and gives no condition. Pass the result to `and(...)`.
 */
export function withinLastDays(column: AnyColumn, days: number | null): SQL | undefined {
  return days === null ? undefined : sql`${column} >= now() - make_interval(days => ${days})`;
}

/** `ILIKE` pattern matching `text` anywhere, with the wildcards of `text` itself escaped. */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** `ILIKE` pattern matching text that starts with `text`, with the wildcards of `text` escaped. */
export function startsWithPattern(text: string): string {
  return `${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** True when an error from a query is a Postgres unique violation (also when the driver wraps it). */
export function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown; cause?: { code?: unknown } } | null) ?? {};
  return code.code === '23505' || code.cause?.code === '23505';
}
