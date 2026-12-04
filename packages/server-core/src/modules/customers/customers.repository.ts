import { Injectable } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../database';
import { customers, type CustomerRow } from './customers.schema';

/** Customer queries. Only this module's service and seed touch the `customers` table. */
@Injectable()
export class CustomersRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByEmail(email: string): Promise<CustomerRow | undefined> {
    const [row] = await this.database.db.select().from(customers).where(eq(customers.email, email));
    return row;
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
}
