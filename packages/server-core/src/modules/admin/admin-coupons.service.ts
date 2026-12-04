import { Injectable } from '@nestjs/common';
import {
  isUuid,
  normalizeEmail,
  type AdminCoupon,
  type AdminCouponDetail,
  type AdminCouponListQuery,
  type AdminCouponListResponse,
  type CreateCouponRequest,
} from '@fena-test-task/shared';
import type { AuditActor } from '../audit';
import { CouponsService, type CouponDetail, type CouponRecord } from '../coupons';
import { CustomersService } from '../customers';
import { NotFoundError, ValidationError } from '../errors';
import { toPerson } from './person';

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
    const { coupons, total } = await this.coupons.listForAdmin(query);
    return {
      coupons: coupons.map(toAdminCoupon),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /** One coupon with the customers who hold it and its redemptions. */
  async detail(id: string): Promise<AdminCouponDetail> {
    if (!isUuid(id)) throw new NotFoundError('Coupon not found.');
    return this.toDetail(await this.coupons.detailForAdmin(id));
  }

  /** Creates a coupon. */
  async create(input: CreateCouponRequest, actor: AuditActor): Promise<AdminCoupon> {
    return toAdminCoupon(await this.coupons.createByAdmin(input, actor));
  }

  /** Expires a coupon now. */
  async expire(id: string, actor: AuditActor): Promise<AdminCoupon> {
    if (!isUuid(id)) throw new NotFoundError('Coupon not found.');
    return toAdminCoupon(await this.coupons.expireByAdmin(id, actor));
  }

  /**
   * Lets the customers with these emails use the coupon. An email that belongs to no customer is a
   * 400 naming it, and nothing is assigned. Customers who hold the coupon already are skipped.
   */
  async assign(id: string, emails: string[], actor: AuditActor): Promise<AdminCouponDetail> {
    if (!isUuid(id)) throw new NotFoundError('Coupon not found.');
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
    const customers = await this.customers.findManyByIds([
      ...detail.assigned.map((row) => row.customerId),
      ...detail.redemptions.map((row) => row.customerId),
    ]);
    const byId = new Map(customers.map((customer) => [customer.id, customer]));
    const person = (id: string) => {
      const customer = byId.get(id);
      return customer ? toPerson(customer) : null;
    };
    return {
      coupon: toAdminCoupon(detail.coupon),
      customers: detail.assigned.flatMap((row) => {
        const customer = person(row.customerId);
        return customer ? [{ ...customer, assignedAt: row.assignedAt.toISOString() }] : [];
      }),
      redemptions: detail.redemptions.map((row) => ({
        id: row.id,
        customer: person(row.customerId),
        orderId: row.orderId,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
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
