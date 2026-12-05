import { inArray } from 'drizzle-orm';
import type { Database } from '../../infrastructure/database';
import { customers } from './customers.schema';

/** Maps emails to customer IDs for scripts that cannot use Nest. */
export async function findCustomerIdsByEmail(
  db: Database,
  emails: readonly string[],
): Promise<Map<string, string>> {
  const rows = await db
    .select({ id: customers.id, email: customers.email })
    .from(customers)
    .where(inArray(customers.email, [...emails]));
  return new Map(rows.map((row) => [row.email, row.id]));
}
