import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { AdminCustomerListQuery } from '@fena-test-task/shared';
import { containsPattern, DatabaseService } from '../database';
import { customers, type CustomerRow } from './customers.schema';

/** Customer queries. Only this module's service and seed touch the `customers` table. */
@Injectable()
export class CustomersRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByEmail(email: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db.select().from(customers).where(eq(customers.email, email));
    return row;
  }

  async findByEmails(emails: readonly string[]): Promise<CustomerRow[]> {
    if (emails.length === 0) return [];
    return this.database.db
      .select()
      .from(customers)
      .where(inArray(customers.email, [...emails]));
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
        // Never reset the order counters of an existing customer.
        set: {
          name: values.name,
          deliveryCountry: values.deliveryCountry,
          orderCurrency: values.orderCurrency,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row as CustomerRow;
  }

  /** Adds 1 to a counter in one atomic statement, so concurrent payments never lose an update. */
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

  /** One page of customers for the admin page: search by name or email, country and currency filters, a sort. Ties break on the ID. */
  async listForAdmin(
    query: AdminCustomerListQuery,
  ): Promise<{ rows: CustomerRow[]; total: number }> {
    const pattern = query.search ? containsPattern(query.search) : undefined;
    const where = and(
      pattern
        ? or(sql`${customers.name} ilike ${pattern}`, sql`${customers.email} ilike ${pattern}`)
        : undefined,
      query.country ? eq(customers.deliveryCountry, query.country) : undefined,
      query.currency ? eq(customers.orderCurrency, query.currency) : undefined,
    );
    const direction = query.dir === 'asc' ? asc : desc;
    const column: Record<AdminCustomerListQuery['sort'], SQL | AnyColumn> = {
      name: sql`lower(${customers.name})`,
      email: customers.email,
      createdAt: customers.createdAt,
      completedOrdersCount: customers.completedOrdersCount,
      abandonedOrdersCount: customers.abandonedOrdersCount,
    };
    const rows = await this.database.db
      .select()
      .from(customers)
      .where(where)
      .orderBy(direction(column[query.sort]), direction(customers.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await this.database.db.select({ total: count() }).from(customers).where(where);
    return { rows, total: totals?.total ?? 0 };
  }

  /** Locks the row until the transaction ends (`FOR UPDATE`): nobody places an order for the customer or edits it meanwhile. */
  async lockForUpdate(id: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .for('update');
    return row;
  }

  /**
   * Takes a weak lock (`FOR KEY SHARE`): it only conflicts with `FOR UPDATE`, so placing an order
   * waits for an admin edit in progress and never blocks the counter updates of payment and expiry.
   */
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
}
