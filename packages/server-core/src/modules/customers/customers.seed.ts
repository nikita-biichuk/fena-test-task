import type { Database } from '../database';
import { customers } from './customers.schema';

/** Emails of the two seed customers, for seeds of other modules that refer to them. */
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

/**
 * Upserts the two seed customers by email. An existing customer keeps its order counters,
 * so re-seeding never rewinds history.
 */
export async function seedCustomers(db: Database): Promise<void> {
  for (const customer of SEED_CUSTOMERS) {
    await db
      .insert(customers)
      .values(customer)
      .onConflictDoUpdate({
        target: customers.email,
        set: {
          name: customer.name,
          deliveryCountry: customer.deliveryCountry,
          orderCurrency: customer.orderCurrency,
        },
      });
  }
}
