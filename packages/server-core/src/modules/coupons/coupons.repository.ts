import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import type {
  AdminCouponListQuery,
  AdminCouponRedemptionListQuery,
  ListPage,
} from '@fena-test-task/shared';
import {
  containsPattern,
  DatabaseService,
  keysetPage,
  type KeysetColumn,
} from '../../infrastructure/database';
import {
  couponRedemptions,
  coupons,
  customerCoupons,
  type CouponRow,
  type RedemptionRow,
} from './coupons.schema';

/** A coupon with the facts its rules need, read in one go. */
export interface CouponFacts extends CouponRow {
  /** Judged by the database clock. */
  expired: boolean;
}

/** How a coupon's redemptions stand. */
export interface RedemptionCounts {
  reserved: number;
  consumed: number;
  released: number;
}

const COUPON_ID: KeysetColumn = { expression: coupons.id, type: 'uuid' };

/**
 * The sort columns of the admin coupons list. A coupon that never expires sorts after every dated
 * one when ascending, like a far future date (`infinity`), so the sort value is never NULL.
 */
const COUPON_SORT_COLUMNS: Record<AdminCouponListQuery['sort'], KeysetColumn> = {
  code: { expression: coupons.code, type: 'text' },
  createdAt: { expression: coupons.createdAt, type: 'timestamptz' },
  discountPercentage: { expression: coupons.discountPercentage, type: 'integer' },
  expiresAt: {
    expression: sql`coalesce(${coupons.expiresAt}, 'infinity'::timestamptz)`,
    type: 'timestamptz',
  },
};

/** A coupon is expired when its expiry is set and has passed on the database clock. */
const EXPIRED = sql`${coupons.expiresAt} is not null and ${coupons.expiresAt} <= now()`;

/** The redemption counts of a coupon nobody used. */
const NO_REDEMPTIONS: RedemptionCounts = { reserved: 0, consumed: 0, released: 0 };

/** A coupon row with how many customers hold it and how its redemptions stand, for the admin page. */
export interface CouponListRow extends CouponFacts {
  assignedCount: number;
  redemptions: RedemptionCounts;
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
      .select(this.factsColumns())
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

  /** The columns of a coupon with its clock-judged `expired` flag. */
  private factsColumns() {
    return {
      id: coupons.id,
      code: coupons.code,
      discountPercentage: coupons.discountPercentage,
      category: coupons.category,
      expiresAt: coupons.expiresAt,
      maxRedemptions: coupons.maxRedemptions,
      createdAt: coupons.createdAt,
      updatedAt: coupons.updatedAt,
      expired: sql<boolean>`${EXPIRED}`,
    };
  }

  /** One page of coupons for the admin page: search by code, an active or expired filter, a sort. Keyset on (sort column, id). */
  async listForAdmin(query: AdminCouponListQuery): Promise<ListPage<CouponListRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    const where = and(
      query.search ? sql`${coupons.code} ilike ${containsPattern(query.search)}` : undefined,
      query.status === 'expired' ? EXPIRED : undefined,
      query.status === 'active' ? sql`not (${EXPIRED})` : undefined,
    );
    const page = await keysetPage({
      request: { scope: 'admin.coupons', sort, dir, filters, cursor, limit },
      sort: COUPON_SORT_COLUMNS[sort],
      id: COUPON_ID,
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...this.factsColumns(), ...keys })
          .from(coupons)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
    return { ...page, items: await this.withCounts(page.items) };
  }

  /** One coupon with the same counts, or nothing. With `lock` the coupon row is locked (`FOR UPDATE`) until the transaction ends. */
  async findForAdmin(id: string, lock = false): Promise<CouponListRow | undefined> {
    const query = this.database.db
      .select(this.factsColumns())
      .from(coupons)
      .where(eq(coupons.id, id));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) return undefined;
    const [withCounts] = await this.withCounts([row]);
    return withCounts;
  }

  /** Adds how many customers hold each coupon and how its redemptions stand. */
  private async withCounts(rows: CouponFacts[]): Promise<CouponListRow[]> {
    const ids = rows.map((row) => row.id);
    const [assigned, redeemed] = await Promise.all([
      this.assignedCounts(ids),
      this.redemptionCounts(ids),
    ]);
    return rows.map((row) => ({
      ...row,
      assignedCount: assigned.get(row.id) ?? 0,
      redemptions: { ...(redeemed.get(row.id) ?? NO_REDEMPTIONS) },
    }));
  }

  private async assignedCounts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.database.db
      .select({ couponId: customerCoupons.couponId, n: count() })
      .from(customerCoupons)
      .where(inArray(customerCoupons.couponId, ids))
      .groupBy(customerCoupons.couponId);
    return new Map(rows.map((row) => [row.couponId, row.n]));
  }

  private async redemptionCounts(ids: string[]): Promise<Map<string, RedemptionCounts>> {
    if (ids.length === 0) return new Map();
    const rows = await this.database.db
      .select({
        couponId: couponRedemptions.couponId,
        status: couponRedemptions.status,
        n: count(),
      })
      .from(couponRedemptions)
      .where(inArray(couponRedemptions.couponId, ids))
      .groupBy(couponRedemptions.couponId, couponRedemptions.status);
    const counts = new Map<string, RedemptionCounts>();
    for (const row of rows) {
      const entry = counts.get(row.couponId) ?? { ...NO_REDEMPTIONS };
      if (row.status === 'reserved' || row.status === 'consumed' || row.status === 'released') {
        entry[row.status] = row.n;
      }
      counts.set(row.couponId, entry);
    }
    return counts;
  }

  async insert(values: typeof coupons.$inferInsert): Promise<CouponRow> {
    const [row] = await this.database.db.insert(coupons).values(values).returning();
    return row as CouponRow;
  }

  /** Sets the expiry to the database clock's now, only if the coupon is not expired already. */
  async expireNow(id: string): Promise<CouponRow | undefined> {
    const [row] = await this.database.db
      .update(coupons)
      .set({ expiresAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(coupons.id, id), sql`not (${EXPIRED})`))
      .returning();
    return row;
  }

  /** Lets these customers use the coupon. Returns the IDs that were not assigned before. */
  async assign(couponId: string, customerIds: string[]): Promise<string[]> {
    if (customerIds.length === 0) return [];
    const rows = await this.database.db
      .insert(customerCoupons)
      .values(customerIds.map((customerId) => ({ couponId, customerId })))
      .onConflictDoNothing()
      .returning({ customerId: customerCoupons.customerId });
    return rows.map((row) => row.customerId);
  }

  /** The latest `limit` customers who may use the coupon, newest assignment first. */
  listAssigned(
    couponId: string,
    limit: number,
  ): Promise<{ customerId: string; assignedAt: Date }[]> {
    return this.database.db
      .select({ customerId: customerCoupons.customerId, assignedAt: customerCoupons.createdAt })
      .from(customerCoupons)
      .where(eq(customerCoupons.couponId, couponId))
      .orderBy(desc(customerCoupons.createdAt), desc(customerCoupons.customerId))
      .limit(limit);
  }

  /** One page of the coupon's redemptions, newest first. Keyset on (created_at, id). */
  listRedemptions(
    couponId: string,
    query: AdminCouponRedemptionListQuery,
  ): Promise<ListPage<RedemptionRow>> {
    return keysetPage({
      request: {
        scope: 'admin.coupon-redemptions',
        sort: 'createdAt',
        dir: 'desc',
        filters: { couponId },
        cursor: query.cursor,
        limit: query.limit,
      },
      sort: { expression: couponRedemptions.createdAt, type: 'timestamptz' },
      id: { expression: couponRedemptions.id, type: 'uuid' },
      fetch: ({ keys, keyset, orderBy, limit }) =>
        this.database.db
          .select({ ...getTableColumns(couponRedemptions), ...keys })
          .from(couponRedemptions)
          .where(and(eq(couponRedemptions.couponId, couponId), keyset))
          .orderBy(...orderBy)
          .limit(limit),
    });
  }
}
