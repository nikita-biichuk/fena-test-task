import { Injectable } from '@nestjs/common';
import {
  COUPON_DETAIL_CUSTOMER_LIMIT,
  type AdminCouponErrorCode,
  type AdminCouponListQuery,
  type AdminCouponRedemptionListQuery,
  type AuditMetadata,
  type CouponRedemptionStatus,
  type CreateCouponRequest,
  type ListPage,
  type ProductCategory,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { isUniqueViolation, TransactionRunner } from '../../infrastructure/database';
import { ConflictError, NotFoundError } from '../../infrastructure/errors';
import type { RedemptionCounts } from './coupon-queries';
import { CouponsAdminRepository, type CouponListRow } from './coupons-admin.repository';
import { normalizeCouponCode } from './domain/coupon-rules';

export interface CouponRecord {
  id: string;
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
  expiresAt: Date | null;
  expired: boolean;
  maxRedemptions: number | null;
  assignedCount: number;
  redemptions: RedemptionCounts;
  createdAt: Date;
}

export interface CouponDetail {
  coupon: CouponRecord;
  assigned: { customerId: string; assignedAt: Date }[];
}

export interface CouponRedemptionRecord {
  id: string;
  customerId: string;
  orderId: string;
  status: CouponRedemptionStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** What the admin panel does with coupons; the order-facing rules are `CouponsService`. */
@Injectable()
export class CouponsAdminService {
  constructor(
    private readonly repository: CouponsAdminRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  async listForAdmin(query: AdminCouponListQuery): Promise<ListPage<CouponRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  async detailForAdmin(id: string): Promise<CouponDetail> {
    const row = await this.repository.findForAdmin(id);
    if (!row) throw new NotFoundError('Coupon not found.');
    return {
      coupon: toRecord(row),
      assigned: await this.repository.listAssigned(id, COUPON_DETAIL_CUSTOMER_LIMIT),
    };
  }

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

  /** The code is kept upper case and is unique (409 `COUPON_CODE_TAKEN`). */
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

  // Orders that already reserved the coupon keep their reservation. The row lock orders this
  // against an order counting redemptions, but only for a coupon with `maxRedemptions`: an
  // unlimited one is read without a lock, so an order in flight can still apply it.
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

  /** Customers who hold it already are skipped. Returns the IDs that were newly assigned. */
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
