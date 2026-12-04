import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Admins of the shop. Separate from customers: an admin can never act as a customer. */
export const admins = pgTable(
  'admins',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: text('name').notNull(),
    // Stored lower case, so the unique constraint is case insensitive.
    email: text('email').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [check('admins_email_lower_check', sql`${t.email} = lower(${t.email})`)],
);

/** A stored admin row. */
export type AdminRow = typeof admins.$inferSelect;
