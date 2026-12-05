import type { Database } from '../../infrastructure/database';
import { customers, customerUpsertSet } from './customers.schema';

export const SEED_CUSTOMER_EMAILS = {
  GB: 'seed-customer-gb@example.com',
  IE: 'seed-customer-ie@example.com',
} as const;

const SEED_CUSTOMERS = [
  {
    name: 'Grace Thompson',
    email: SEED_CUSTOMER_EMAILS.GB,
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
  },
  {
    name: 'Aoife Murphy',
    email: SEED_CUSTOMER_EMAILS.IE,
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
  },
];

/** An existing customer keeps its order counters, so re-seeding never rewinds history. */
export async function seedCustomers(db: Database): Promise<void> {
  for (const customer of SEED_CUSTOMERS) {
    await db
      .insert(customers)
      .values(customer)
      .onConflictDoUpdate({ target: customers.email, set: customerUpsertSet(customer) });
  }
}
