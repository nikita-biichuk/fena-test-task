import { Injectable } from '@nestjs/common';
import {
  normalizeEmail,
  type AdminCoupon,
  type AdminCouponDetail,
  type AdminCouponListQuery,
  type AdminCouponListResponse,
  type AdminCouponRedemptionListQuery,
  type AdminCouponRedemptionListResponse,
  type CreateCouponRequest,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { CouponsService, type CouponDetail, type CouponRecord } from '../../coupons';
import { CustomersService } from '../../customers';
import { ValidationError, requireUuid } from '../../../infrastructure/errors';
import { toPerson } from '../common/person';

/**
 * The admin's view of coupons and their actions. Create, expire and assign are `CouponsService`
 * writes (audited there); this service turns customer emails into IDs and names into the detail.
 */
@Injectable()
export class AdminCouponsService {
  constructor(
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
  ) {}

  /** One page of coupons. */
  async list(query: AdminCouponListQuery): Promise<AdminCouponListResponse> {
    const { items, nextCursor, prevCursor } = await this.coupons.listForAdmin(query);
    return { items: items.map(toAdminCoupon), nextCursor, prevCursor };
  }

  /** One page of the redemptions of a coupon, newest first, each with its customer. */
  async redemptions(
    id: string,
    query: AdminCouponRedemptionListQuery,
  ): Promise<AdminCouponRedemptionListResponse> {
    requireUuid(id, 'Coupon not found.');
    const { items, nextCursor, prevCursor } = await this.coupons.listRedemptionsForAdmin(id, query);
    const customers = await this.customers.findManyByIds(items.map((row) => row.customerId));
    const byId = new Map(customers.map((customer) => [customer.id, toPerson(customer)]));
    return {
      items: items.map((row) => ({
        id: row.id,
        customer: byId.get(row.customerId) ?? null,
        orderId: row.orderId,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      nextCursor,
      prevCursor,
    };
  }

  /** One coupon with the customers who hold it. */
  async detail(id: string): Promise<AdminCouponDetail> {
    requireUuid(id, 'Coupon not found.');
    return this.toDetail(await this.coupons.detailForAdmin(id));
  }

  /** Creates a coupon. */
  async create(input: CreateCouponRequest, actor: AuditActor): Promise<AdminCoupon> {
    return toAdminCoupon(await this.coupons.createByAdmin(input, actor));
  }

  /** Expires a coupon now. */
  async expire(id: string, actor: AuditActor): Promise<AdminCoupon> {
    requireUuid(id, 'Coupon not found.');
    return toAdminCoupon(await this.coupons.expireByAdmin(id, actor));
  }

  /**
   * Lets the customers with these emails use the coupon. An email that belongs to no customer is a
   * 400 naming it, and nothing is assigned. Customers who hold the coupon already are skipped.
   */
  async assign(id: string, emails: string[], actor: AuditActor): Promise<AdminCouponDetail> {
    requireUuid(id, 'Coupon not found.');
    const found = await this.customers.findManyByEmails(emails);
    const known = new Set(found.map((customer) => customer.email));
    const unknown = [...new Set(emails.map(normalizeEmail))].filter((email) => !known.has(email));
    if (unknown.length > 0) {
      throw new ValidationError([
        { path: 'emails', message: `No customer has these emails: ${unknown.join(', ')}.` },
      ]);
    }
    await this.coupons.assignByAdmin(
      id,
      found.map((customer) => customer.id),
      actor,
    );
    return this.detail(id);
  }

  private async toDetail(detail: CouponDetail): Promise<AdminCouponDetail> {
    const customers = await this.customers.findManyByIds(
      detail.assigned.map((row) => row.customerId),
    );
    const byId = new Map(customers.map((customer) => [customer.id, toPerson(customer)]));
    return {
      coupon: toAdminCoupon(detail.coupon),
      customers: detail.assigned.flatMap((row) => {
        const customer = byId.get(row.customerId);
        return customer ? [{ ...customer, assignedAt: row.assignedAt.toISOString() }] : [];
      }),
    };
  }
}

function toAdminCoupon(coupon: CouponRecord): AdminCoupon {
  return {
    id: coupon.id,
    code: coupon.code,
    discountPercentage: coupon.discountPercentage,
    category: coupon.category,
    expiresAt: coupon.expiresAt?.toISOString() ?? null,
    expired: coupon.expired,
    maxRedemptions: coupon.maxRedemptions,
    assignedCount: coupon.assignedCount,
    redemptions: coupon.redemptions,
    createdAt: coupon.createdAt.toISOString(),
  };
}
