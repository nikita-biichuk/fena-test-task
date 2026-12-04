import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

/** `column IN ('a', 'b')` for a fixed list of known string values, for CHECK constraints. */
export function inList(column: AnyColumn, values: readonly string[]): SQL {
  const literals = values.map((value) => sql.raw(`'${value.replaceAll("'", "''")}'`));
  return sql`${column} in (${sql.join(literals, sql`, `)})`;
}
