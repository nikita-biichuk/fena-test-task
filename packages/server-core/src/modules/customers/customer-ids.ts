import { inArray } from 'drizzle-orm';
import type { Database } from '../../infrastructure/database';
import { customers } from './customers.schema';

/**
 * For scripts that cannot use Nest (the coupon seed). Emails with no customer are missing from the
 * map.
 */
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
