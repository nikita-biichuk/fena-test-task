import { Injectable } from '@nestjs/common';
import {
  COUPON_DETAIL_CUSTOMER_LIMIT,
  type AdminCouponErrorCode,
  type AdminCouponListQuery,
  type AdminCouponRedemptionListQuery,
  type AuditMetadata,
  type CouponErrorCode,
  type CouponRedemptionStatus,
  type CreateCouponRequest,
  type ListPage,
  type ProductCategory,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { isUniqueViolation, TransactionRunner } from '../../infrastructure/database';
import { ConflictError, NotFoundError, UnprocessableError } from '../../infrastructure/errors';
import { CouponsRepository, type CouponListRow, type RedemptionCounts } from './coupons.repository';
import { couponRefusal, normalizeCouponCode } from './domain/coupon-rules';

/** A coupon that may be used for an order: what pricing needs, and what the order snapshots. */
export interface UsableCoupon {
  id: string;
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
}

/** What `CouponsService.use` needs to judge a coupon. */
export interface CouponUseRequest {
  customerId: string;
  code: string;
  /** The category of each cart line. */
  lineCategories: readonly (ProductCategory | null)[];
  /** Lock the coupon row until the transaction ends. Placing an order does, a quote does not. */
  lock: boolean;
  /**
   * The caller is a guest who only named the customer's email: "not assigned" is then answered
   * as "unknown", so an email cannot be used to find out which codes a customer holds.
   */
  guest?: boolean;
}

const REFUSAL_MESSAGES: Record<CouponErrorCode, string> = {
  COUPON_UNKNOWN: 'This coupon code does not exist.',
  COUPON_NOT_ASSIGNED: 'This coupon is not available for your account.',
  COUPON_EXPIRED: 'This coupon has expired.',
  COUPON_NO_MATCHING_LINES: 'This coupon does not apply to any item in your cart.',
  COUPON_EXHAUSTED: 'This coupon has no redemptions left.',
};

/** 422 with a specific coupon code, so the checkout can say exactly why. */
export class CouponRejectedError extends UnprocessableError {
  constructor(readonly reason: CouponErrorCode) {
    super(REFUSAL_MESSAGES[reason], { code: reason });
  }
}

/** A coupon as the admin page shows it. */
export interface CouponRecord {
  id: string;
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
  expiresAt: Date | null;
  /** Judged by the database clock. */
  expired: boolean;
  maxRedemptions: number | null;
  assignedCount: number;
  redemptions: RedemptionCounts;
  createdAt: Date;
}

/** A coupon with who holds it, customers by ID. */
export interface CouponDetail {
  coupon: CouponRecord;
  assigned: { customerId: string; assignedAt: Date }[];
}

/** One use of a coupon, the customer and the order by ID. */
export interface CouponRedemptionRecord {
  id: string;
  customerId: string;
  orderId: string;
  status: CouponRedemptionStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Coupons, who may use them and how often they were used. */
@Injectable()
export class CouponsService {
  constructor(
    private readonly repository: CouponsRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  /** One page of coupons for the admin page. */
  async listForAdmin(query: AdminCouponListQuery): Promise<ListPage<CouponRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  /** One coupon with the customers who hold it, or 404. */
  async detailForAdmin(id: string): Promise<CouponDetail> {
    const row = await this.repository.findForAdmin(id);
    if (!row) throw new NotFoundError('Coupon not found.');
    return {
      coupon: toRecord(row),
      assigned: await this.repository.listAssigned(id, COUPON_DETAIL_CUSTOMER_LIMIT),
    };
  }

  /** One page of the redemptions of a coupon, newest first, or 404 when there is no such coupon. */
  async listRedemptionsForAdmin(
    id: string,
    query: AdminCouponRedemptionListQuery,
  ): Promise<ListPage<CouponRedemptionRecord>> {
    if (!(await this.repository.findForAdmin(id))) throw new NotFoundError('Coupon not found.');
    const { items, nextCursor, prevCursor } = await this.repository.listRedemptions(id, query);
    return {
      items: items.map((redemption) => ({
        id: redemption.id,
        customerId: redemption.customerId,
        orderId: redemption.orderId,
        status: redemption.status as CouponRedemptionStatus,
        createdAt: redemption.createdAt,
        updatedAt: redemption.updatedAt,
      })),
      nextCursor,
      prevCursor,
    };
  }

  /** An admin creates a coupon. The code is kept upper case and is unique (409 `COUPON_CODE_TAKEN`). Audited in the same transaction. */
  async createByAdmin(input: CreateCouponRequest, actor: AuditActor): Promise<CouponRecord> {
    return this.transactions.run(async () => {
      let row;
      try {
        row = await this.repository.insert({
          code: normalizeCouponCode(input.code),
          discountPercentage: input.discountPercentage,
          category: input.category,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          maxRedemptions: input.maxRedemptions,
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictError('A coupon with this code already exists.', {
            code: 'COUPON_CODE_TAKEN' satisfies AdminCouponErrorCode,
          });
        }
        throw error;
      }
      await this.audit.record({
        action: 'coupon.created',
        actor,
        target: { type: 'coupon', id: row.id },
        metadata: {
          changes: {
            code: { from: null, to: row.code },
            discountPercentage: { from: null, to: row.discountPercentage },
            category: { from: null, to: row.category },
            expiresAt: { from: null, to: row.expiresAt?.toISOString() ?? null },
            maxRedemptions: { from: null, to: row.maxRedemptions },
          },
        },
      });
      return await this.requireForAdmin(row.id);
    });
  }

  /**
   * An admin expires a coupon now: its expiry becomes the database clock's now, so it is refused from
   * the next check on. Orders that already reserved it keep their reservation. The coupon row is
   * locked, so this cannot interleave with an order counting its redemptions. 409
   * `COUPON_ALREADY_EXPIRED` if it expired already. Audited in the same transaction.
   */
  async expireByAdmin(id: string, actor: AuditActor): Promise<CouponRecord> {
    return this.transactions.run(async () => {
      const current = await this.repository.findForAdmin(id, true);
      if (!current) throw new NotFoundError('Coupon not found.');
      const row = await this.repository.expireNow(id);
      if (!row) {
        throw new ConflictError('This coupon has already expired.', {
          code: 'COUPON_ALREADY_EXPIRED' satisfies AdminCouponErrorCode,
        });
      }
      await this.audit.record({
        action: 'coupon.expired',
        actor,
        target: { type: 'coupon', id },
        metadata: {
          changes: {
            expiresAt: {
              from: current.expiresAt?.toISOString() ?? null,
              to: row.expiresAt?.toISOString() ?? null,
            },
          },
        },
      });
      return await this.requireForAdmin(id);
    });
  }

  /**
   * An admin lets customers (by ID) use a coupon. Customers who hold it already are skipped. Returns
   * the IDs that were newly assigned. Audited in the same transaction when anything was added.
   */
  async assignByAdmin(id: string, customerIds: string[], actor: AuditActor): Promise<string[]> {
    return this.transactions.run(async () => {
      const current = await this.repository.findForAdmin(id, true);
      if (!current) throw new NotFoundError('Coupon not found.');
      const added = await this.repository.assign(id, [...new Set(customerIds)]);
      if (added.length > 0) {
        const changes: NonNullable<AuditMetadata['changes']> = {
          assignedCount: { from: current.assignedCount, to: current.assignedCount + added.length },
        };
        await this.audit.record({
          action: 'coupon.assigned',
          actor,
          target: { type: 'coupon', id },
          metadata: { changes, customerIds: added },
        });
      }
      return added;
    });
  }

  private async requireForAdmin(id: string): Promise<CouponRecord> {
    const row = await this.repository.findForAdmin(id);
    if (!row) throw new NotFoundError('Coupon not found.');
    return toRecord(row);
  }

  /**
   * Checks that this customer may use this coupon on this cart and returns it, or throws
   * `CouponRejectedError` with the specific reason. With `lock` the coupon row is locked, so the
   * redemption count read here stays true until the caller's transaction ends. Only a coupon with
   * `maxRedemptions` is locked: with no limit there is no count to protect.
   */
  async use(request: CouponUseRequest): Promise<UsableCoupon> {
    const code = normalizeCouponCode(request.code);
    let found = await this.repository.findByCode(code, false);
    // Only a coupon with a redemption limit has a count to protect. An unlimited one is read
    // without a lock, so a code sent to everyone does not queue every checkout on one row.
    if (found && request.lock && found.maxRedemptions !== null) {
      found = await this.repository.findByCode(code, true);
    }
    const refusal = couponRefusal({
      coupon: found
        ? {
            category: found.category as ProductCategory | null,
            maxRedemptions: found.maxRedemptions,
            expired: found.expired,
          }
        : null,
      assignedToCustomer: found
        ? await this.repository.isAssigned(found.id, request.customerId)
        : false,
      lineCategories: request.lineCategories,
      activeRedemptions: found ? await this.repository.countActiveRedemptions(found.id) : 0,
    });
    if (refusal || !found) {
      const hidden = request.guest && refusal === 'COUPON_NOT_ASSIGNED';
      throw new CouponRejectedError(hidden ? 'COUPON_UNKNOWN' : (refusal ?? 'COUPON_UNKNOWN'));
    }
    return {
      id: found.id,
      code: found.code,
      discountPercentage: found.discountPercentage,
      category: found.category as ProductCategory | null,
    };
  }

  /** Holds one redemption of the coupon for a pending order. Call inside the order's transaction. */
  async reserve(input: { couponId: string; customerId: string; orderId: string }): Promise<void> {
    await this.repository.insertReserved(input);
  }

  /** Marks the order's reserved redemption as used, because the order was paid. Safe to repeat. */
  consumeForOrder(orderId: string): Promise<boolean> {
    return this.repository.settleReserved(orderId, 'consumed');
  }

  /** Gives the order's reserved redemption back, because the order expired. Safe to repeat. */
  releaseForOrder(orderId: string): Promise<boolean> {
    return this.repository.settleReserved(orderId, 'released');
  }
}

function toRecord(row: CouponListRow): CouponRecord {
  return {
    id: row.id,
    code: row.code,
    discountPercentage: row.discountPercentage,
    category: row.category as ProductCategory | null,
    expiresAt: row.expiresAt,
    expired: row.expired,
    maxRedemptions: row.maxRedemptions,
    assignedCount: row.assignedCount,
    redemptions: row.redemptions,
    createdAt: row.createdAt,
  };
}
