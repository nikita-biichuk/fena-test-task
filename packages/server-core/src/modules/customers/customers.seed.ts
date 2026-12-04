import type { Database } from '../database';
import { customers } from './customers.schema';

const SEED_CUSTOMERS = [
  {
    name: 'Grace Thompson',
    email: 'seed-customer-gb@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
  },
  {
    name: 'Aoife Murphy',
    email: 'seed-customer-ie@example.com',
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
