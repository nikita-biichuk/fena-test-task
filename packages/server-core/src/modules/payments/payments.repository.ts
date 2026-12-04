import { Injectable } from '@nestjs/common';
import { count, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../database';
import { paymentAttempts, type PaymentAttemptRow } from './payments.schema';

/** Payment attempt queries. Uses the current transaction when there is one. */
@Injectable()
export class PaymentsRepository {
  constructor(private readonly database: DatabaseService) {}

  async insertAttempt(values: typeof paymentAttempts.$inferInsert): Promise<PaymentAttemptRow> {
    const [row] = await this.database.db.insert(paymentAttempts).values(values).returning();
    return row as PaymentAttemptRow;
  }

  /** How many attempts the order has had so far, for numbering the next one. */
  async countForOrder(orderId: string): Promise<number> {
    const [row] = await this.database.db
      .select({ n: count() })
      .from(paymentAttempts)
      .where(eq(paymentAttempts.orderId, orderId));
    return row?.n ?? 0;
  }

  /** The customer's attempts, newest first. */
  listForCustomer(customerId: string, limit: number): Promise<PaymentAttemptRow[]> {
    return this.database.db
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.customerId, customerId))
      .orderBy(desc(paymentAttempts.createdAt), desc(paymentAttempts.id))
      .limit(limit);
  }
}
