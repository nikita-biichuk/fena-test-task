import { Injectable } from '@nestjs/common';
import {
  type CustomerListQuery,
  type AdminRefund,
  type AdminRefundListQuery,
  type AdminRefundListResponse,
  type OrderRefundResponse,
  type RefundListResponse,
  type RefundResponse,
} from '@fena-test-task/shared';
import { originMetadata, type AuditActor, type RequestOrigin } from '../audit';
import type { Principal } from '../auth';
import { CustomersService } from '../customers';
import { NotFoundError, requireUuid } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { OrderLifecycleService } from '../orders';
import { SettingsService } from '../settings';
import type { CurrencyTotal } from './domain/net-by-currency';
import { RefundOpeningService } from './refund-opening.service';
import { RefundNotFoundError } from './refunds.errors';
import { adminIdOf } from './refund-actor';
import { toAdminRefund, toCustomerRefund } from './refunds.mapper';
import { RefundsRepository } from './refunds.repository';
import type { RefundRow } from './refunds.schema';

const REFUND_REQUEST_ENDPOINT = 'orders.refund';
const ADMIN_REFUND_REQUEST_ENDPOINT = 'admin.orders.refund';

interface RefundRequestContext {
  idempotencyKey: string;
  origin: RequestOrigin;
}

/** Requesting a refund, and the reads of the customer and the admin screens; decisions are `RefundDecisionsService`. */
@Injectable()
export class RefundsService {
  constructor(
    private readonly repository: RefundsRepository,
    private readonly lifecycle: OrderLifecycleService,
    private readonly idempotency: IdempotencyService,
    private readonly settings: SettingsService,
    private readonly customers: CustomersService,
    private readonly opening: RefundOpeningService,
  ) {}

  /** Requests a refund: locks the order, checks paid, no open refund and window (409 if not). */
  async request(
    orderId: string,
    principal: Principal,
    context: RefundRequestContext,
  ): Promise<IdempotentResult<RefundResponse>> {
    const target = await this.lifecycle.findRefundTarget(orderId, principal);
    const windowDays = await this.settings.get('refundWindowDays');

    return this.idempotency.execute<RefundResponse>(
      {
        endpoint: REFUND_REQUEST_ENDPOINT,
        resourceId: target.id,
        key: context.idempotencyKey,
        body: {},
      },
      async () => {
        const refund = await this.opening.open(
          target.id,
          windowDays,
          undefined,
          originMetadata(context.origin),
        );
        return { status: 201, body: { refund: toCustomerRefund(refund) } };
      },
    );
  }

  /**
   * An admin opens the refund for a customer who asked by phone: the same checks and the same row
   * as the customer's own request, audited with the admin as the actor and the status change from
   * nothing to `requested`. Needs its own `Idempotency-Key`, scoped per order.
   */
  async requestForCustomer(
    orderId: string,
    actor: AuditActor,
    context: RefundRequestContext,
  ): Promise<IdempotentResult<RefundResponse>> {
    adminIdOf(actor);
    requireUuid(orderId, () => new NotFoundError('Order not found.'));
    const windowDays = await this.settings.get('refundWindowDays');
    return this.idempotency.execute<RefundResponse>(
      {
        endpoint: ADMIN_REFUND_REQUEST_ENDPOINT,
        resourceId: orderId,
        key: context.idempotencyKey,
        body: {},
      },
      async () => {
        const refund = await this.opening.open(orderId, windowDays, actor, {
          onBehalfOfCustomer: true,
          changes: { status: { from: null, to: 'requested' } },
          ...originMetadata(context.origin),
        });
        return { status: 201, body: { refund: toCustomerRefund(refund) } };
      },
    );
  }

  async listMine(principal: Principal, query: CustomerListQuery): Promise<RefundListResponse> {
    const customerId = this.customerIdOf(principal);
    const { items, nextCursor, prevCursor } = await this.repository.listForCustomer(
      customerId,
      query,
    );
    return { items: items.map(toCustomerRefund), nextCursor, prevCursor };
  }

  async findForOrder(orderId: string, principal: Principal): Promise<OrderRefundResponse> {
    const target = await this.lifecycle.findRefundTarget(orderId, principal);
    const row = await this.repository.findLatestByOrder(target.id);
    return { refund: row ? toCustomerRefund(row) : null };
  }

  async findForOrderAdmin(orderId: string): Promise<AdminRefund | null> {
    const row = await this.repository.findLatestByOrder(orderId);
    return row ? this.toAdmin(row) : null;
  }

  refundedTotals(days: number | null): Promise<CurrencyTotal[]> {
    return this.repository.refundedTotals(days);
  }

  async listForAdmin(query: AdminRefundListQuery): Promise<AdminRefundListResponse> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    const customers = await this.customers.findManyByIds(items.map((row) => row.customerId));
    const byId = new Map(customers.map((customer) => [customer.id, customer]));
    return {
      items: items.map((row) => toAdminRefund(row, byId.get(row.customerId))),
      nextCursor,
      prevCursor,
    };
  }

  private async toAdmin(row: RefundRow): Promise<AdminRefund> {
    return toAdminRefund(row, (await this.customers.findById(row.customerId)) ?? undefined);
  }

  private customerIdOf(principal: Principal): string {
    if (principal.kind !== 'customer') throw new RefundNotFoundError();
    return principal.id;
  }
}
