import { Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../database';
import { couponRedemptions, coupons, customerCoupons, type CouponRow } from './coupons.schema';

/** A coupon with the facts its rules need, read in one go. */
export interface CouponFacts extends CouponRow {
  /** Judged by the database clock. */
  expired: boolean;
}

/** Coupon queries. Only this module's service and seed touch these tables. */
@Injectable()
export class CouponsRepository {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Finds a coupon by its upper case code. With `lock` the row is locked until the transaction
   * ends (`FOR UPDATE`), so concurrent orders count its redemptions one at a time.
   */
  async findByCode(code: string, lock: boolean): Promise<CouponFacts | undefined> {
    const query = this.database.db
      .select({
        id: coupons.id,
        code: coupons.code,
        discountPercentage: coupons.discountPercentage,
        category: coupons.category,
        expiresAt: coupons.expiresAt,
        maxRedemptions: coupons.maxRedemptions,
        createdAt: coupons.createdAt,
        updatedAt: coupons.updatedAt,
        expired: sql<boolean>`${coupons.expiresAt} is not null and ${coupons.expiresAt} <= now()`,
      })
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

  /** Redemptions that count against `maxRedemptions`: reserved by a pending order or consumed. */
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

  /**
   * Moves the order's redemption from `reserved` to `consumed` (the order was paid) or to
   * `released` (it expired). Guarded on `reserved`, so repeating it changes nothing. Returns
   * whether a redemption changed.
   */
  async settleReserved(orderId: string, status: 'consumed' | 'released'): Promise<boolean> {
    const rows = await this.database.db
      .update(couponRedemptions)
      .set({ status, updatedAt: sql`now()` })
      .where(and(eq(couponRedemptions.orderId, orderId), eq(couponRedemptions.status, 'reserved')))
      .returning({ id: couponRedemptions.id });
    return rows.length > 0;
  }
}
