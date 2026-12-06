import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

/** `in (...)` over string literals. CHECK constraints need literals, so call it only with constant lists. */
export function inList(column: AnyColumn, values: readonly string[]): SQL {
  const literals = values.map((value) => sql.raw(`'${value.replaceAll("'", "''")}'`));
  return sql`${column} in (${sql.join(literals, sql`, `)})`;
}

/** Turns UTC days into a half open range, so `2026-12-04` ends before 5 December. */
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
