import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import {
  COUNTRIES,
  CURRENCIES,
  CUSTOMER_STATUSES,
  type CustomerStatus,
} from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

export const customers = pgTable(
  'customers',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: text('name').notNull(),
    // Stored lower case, so the unique constraint is case insensitive.
    email: text('email').notNull().unique(),
    deliveryCountry: text('delivery_country').notNull(),
    orderCurrency: text('order_currency').notNull(),
    status: text('status').$type<CustomerStatus>().notNull().default('active'),
    // Set exactly while the account is suspended.
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    suspensionReason: text('suspension_reason'),
    completedOrdersCount: integer('completed_orders_count').notNull().default(0),
    abandonedOrdersCount: integer('abandoned_orders_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    // One index per sort column of the admin list, each ended by the ID (the keyset tie break).
    index('customers_name_idx').on(sql`lower(${t.name})`, t.id),
    index('customers_email_idx').on(t.email, t.id),
    index('customers_created_idx').on(t.createdAt, t.id),
    index('customers_completed_idx').on(t.completedOrdersCount, t.id),
    index('customers_abandoned_idx').on(t.abandonedOrdersCount, t.id),
    // The status filter of the admin list, newest first.
    index('customers_status_created_idx').on(t.status, t.createdAt, t.id),
    check('customers_status_check', inList(t.status, CUSTOMER_STATUSES)),
    check(
      'customers_suspension_check',
      sql`(${t.status} = 'suspended') = (${t.suspendedAt} is not null) and (${t.suspendedAt} is null) = (${t.suspensionReason} is null)`,
    ),
    check('customers_email_lower_check', sql`${t.email} = lower(${t.email})`),
    check('customers_country_check', inList(t.deliveryCountry, COUNTRIES)),
    check('customers_currency_check', inList(t.orderCurrency, CURRENCIES)),
    check(
      'customers_counts_check',
      sql`${t.completedOrdersCount} >= 0 and ${t.abandonedOrdersCount} >= 0`,
    ),
  ],
);

export type CustomerRow = typeof customers.$inferSelect;

/** The order counters are left out, so an existing customer's history is never reset. */
export function customerUpsertSet(values: typeof customers.$inferInsert) {
  return {
    name: values.name,
    deliveryCountry: values.deliveryCountry,
    orderCurrency: values.orderCurrency,
  };
}
