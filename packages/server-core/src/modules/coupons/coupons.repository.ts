import { Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../../infrastructure/database';
import { couponFactsColumns, type CouponFacts } from './coupon-queries';
import { couponRedemptions, coupons, customerCoupons } from './coupons.schema';

/** The order-facing queries: find a coupon by code, check who holds it, count and settle redemptions. */
@Injectable()
export class CouponsRepository {
  constructor(private readonly database: DatabaseService) {}

  // With `lock` the row stays locked until the transaction
  // ends, so concurrent orders count redemptions one at a time.
  async findByCode(code: string, lock: boolean): Promise<CouponFacts | undefined> {
    const query = this.database.db
      .select(couponFactsColumns())
      .from(coupons)
      .where(eq(coupons.code, code));
    const [row] = await (lock ? query.for('update') : query);
    return row;
  }

  async isAssigned(couponId: string, customerId: string): Promise<boolean> {
    const rows = await this.database.db
      .select({ couponId: customerCoupons.couponId })
      .from(customerCoupons)
      .where(
        and(eq(customerCoupons.couponId, couponId), eq(customerCoupons.customerId, customerId)),
      );
    return rows.length > 0;
  }

  async countActiveRedemptions(couponId: string): Promise<number> {
    const [row] = await this.database.db
      .select({ n: sql<number>`count(*)::int` })
      .from(couponRedemptions)
      .where(
        and(
          eq(couponRedemptions.couponId, couponId),
          inArray(couponRedemptions.status, ['reserved', 'consumed']),
        ),
      );
    return row?.n ?? 0;
  }

  async insertReserved(values: {
    couponId: string;
    customerId: string;
    orderId: string;
  }): Promise<void> {
    await this.database.db.insert(couponRedemptions).values({ ...values, status: 'reserved' });
  }

  /** Settles a reserved redemption (guarded, so repeating it is harmless). */
  async settleReserved(orderId: string, status: 'consumed' | 'released'): Promise<boolean> {
    const rows = await this.database.db
      .update(couponRedemptions)
      .set({ status, updatedAt: sql`now()` })
      .where(and(eq(couponRedemptions.orderId, orderId), eq(couponRedemptions.status, 'reserved')))
      .returning({ id: couponRedemptions.id });
    return rows.length > 0;
  }

  async removeAssignmentsOf(customerId: string): Promise<number> {
    const rows = await this.database.db
      .delete(customerCoupons)
      .where(eq(customerCoupons.customerId, customerId))
      .returning({ couponId: customerCoupons.couponId });
    return rows.length;
  }
}
