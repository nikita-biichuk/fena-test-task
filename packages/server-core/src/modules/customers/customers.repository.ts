import { Injectable } from '@nestjs/common';
import { and, eq, getTableColumns, inArray, ne, or, sql } from 'drizzle-orm';
import type { AdminCustomerListQuery, ListPage } from '@fena-test-task/shared';
import {
  containsPattern,
  DatabaseService,
  keysetPage,
  type KeysetColumn,
} from '../../infrastructure/database';
import { customers, customerUpsertSet, type CustomerRow } from './customers.schema';

const CUSTOMER_SORT_COLUMNS: Record<AdminCustomerListQuery['sort'], KeysetColumn> = {
  name: { expression: sql`lower(${customers.name})`, type: 'text' },
  email: { expression: customers.email, type: 'text' },
  createdAt: { expression: customers.createdAt, type: 'timestamptz' },
  completedOrdersCount: { expression: customers.completedOrdersCount, type: 'integer' },
  abandonedOrdersCount: { expression: customers.abandonedOrdersCount, type: 'integer' },
};

@Injectable()
export class CustomersRepository {
  constructor(private readonly database: DatabaseService) {}

  // A deleted account is found by its ID only: its placeholder email must not look like a live one.
  async findByEmail(email: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(customers)
      .where(and(eq(customers.email, email), ne(customers.status, 'deleted')));
    return row;
  }

  async findByEmails(emails: readonly string[]): Promise<CustomerRow[]> {
    if (emails.length === 0) return [];
    return this.database.db
      .select()
      .from(customers)
      .where(and(inArray(customers.email, [...emails]), ne(customers.status, 'deleted')));
  }

  async findById(id: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db.select().from(customers).where(eq(customers.id, id));
    return row;
  }

  async findByIds(ids: readonly string[]): Promise<CustomerRow[]> {
    if (ids.length === 0) return [];
    return this.database.db
      .select()
      .from(customers)
      .where(inArray(customers.id, [...ids]));
  }

  async upsertByEmail(values: typeof customers.$inferInsert): Promise<CustomerRow> {
    const [row] = await this.database.db
      .insert(customers)
      .values(values)
      .onConflictDoUpdate({
        target: customers.email,
        set: { ...customerUpsertSet(values), updatedAt: new Date() },
      })
      .returning();
    return row as CustomerRow;
  }

  /** One atomic statement, so concurrent payments never lose an update. */
  async incrementCounter(
    id: string,
    counter: 'completedOrdersCount' | 'abandonedOrdersCount',
  ): Promise<void> {
    const column = customers[counter];
    await this.database.db
      .update(customers)
      .set({ [counter]: sql`${column} + 1`, updatedAt: sql`now()` })
      .where(eq(customers.id, id));
  }

  listForAdmin(query: AdminCustomerListQuery): Promise<ListPage<CustomerRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    const pattern = query.search ? containsPattern(query.search) : undefined;
    const where = and(
      query.id ? eq(customers.id, query.id) : undefined,
      pattern
        ? or(sql`${customers.name} ilike ${pattern}`, sql`${customers.email} ilike ${pattern}`)
        : undefined,
      query.status ? eq(customers.status, query.status) : undefined,
      query.country ? eq(customers.deliveryCountry, query.country) : undefined,
      query.currency ? eq(customers.orderCurrency, query.currency) : undefined,
    );
    return keysetPage({
      request: { scope: 'admin.customers', sort, dir, filters, cursor, limit },
      sort: CUSTOMER_SORT_COLUMNS[sort],
      id: { expression: customers.id, type: 'uuid' },
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(customers), ...keys })
          .from(customers)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }

  /** Nobody places an order for the customer or edits it meanwhile. */
  async lockForUpdate(id: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .for('update');
    return row;
  }

  // `FOR KEY SHARE` only conflicts with `FOR UPDATE`: an order being placed waits
  // for an admin edit but never blocks the counter updates of payment and expiry.
  async lockForOrder(id: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .for('key share');
    return row;
  }

  async updateFields(
    id: string,
    patch: Partial<Pick<CustomerRow, 'name' | 'email' | 'deliveryCountry' | 'orderCurrency'>>,
  ): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .update(customers)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(eq(customers.id, id))
      .returning();
    return row;
  }

  /** Guarded on `active`: a suspended or deleted account is left as it is. */
  async markSuspended(id: string, reason: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .update(customers)
      .set({
        status: 'suspended',
        suspendedAt: sql`now()`,
        suspensionReason: reason,
        updatedAt: sql`now()`,
      })
      .where(and(eq(customers.id, id), eq(customers.status, 'active')))
      .returning();
    return row;
  }

  /** Guarded on `suspended`. */
  async markActive(id: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .update(customers)
      .set({ status: 'active', suspendedAt: null, suspensionReason: null, updatedAt: sql`now()` })
      .where(and(eq(customers.id, id), eq(customers.status, 'suspended')))
      .returning();
    return row;
  }

  /** Guarded on not yet `deleted`; the suspension reason (free text) goes with the name and email. */
  async markDeleted(
    id: string,
    anonymous: { name: string; email: string },
  ): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .update(customers)
      .set({
        ...anonymous,
        status: 'deleted',
        suspendedAt: null,
        suspensionReason: null,
        updatedAt: sql`now()`,
      })
      .where(and(eq(customers.id, id), ne(customers.status, 'deleted')))
      .returning();
    return row;
  }
}
