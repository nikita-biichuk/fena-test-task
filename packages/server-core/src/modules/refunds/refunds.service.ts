import { Injectable } from '@nestjs/common';
import {
  DELETED_ACCOUNT_TEXT_REMOVED,
  type CustomerListQuery,
  orderReference,
  type Currency,
  type AdminRefund,
  type AdminRefundListQuery,
  type AdminRefundListResponse,
  type OrderRefundResponse,
  type RefundListResponse,
  type RefundResponse,
  type RefundSimulatedOutcome,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type AuditActor, type RequestOrigin } from '../audit';
import type { Principal } from '../auth';
import { CustomersService, greetingNameOf } from '../customers';
import { TransactionRunner } from '../../infrastructure/database';
import { ForbiddenError, NotFoundError, requireUuid } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { OutboxService } from '../notifications';
import { OrderLifecycleService } from '../orders';
import { SettingsService } from '../settings';
import { refundRequestRefusal } from './domain/refund-request';
import { RefundJobScheduler } from './processing/refund-job.scheduler';
import {
  RefundInvalidTransitionError,
  RefundNotFoundError,
  RefundRefusedError,
} from './refunds.errors';
import { toAdminRefund, toCustomerRefund } from './refunds.mapper';
import { RefundsRepository } from './refunds.repository';
import type { RefundRow } from './refunds.schema';

const REFUND_REQUEST_ENDPOINT = 'orders.refund';

interface RefundRequestContext {
  idempotencyKey: string;
  origin: RequestOrigin;
}

/** Every refund change audits (a rejection also emails) in its own transaction. */
@Injectable()
export class RefundsService {
  constructor(
    private readonly repository: RefundsRepository,
    private readonly lifecycle: OrderLifecycleService,
    private readonly idempotency: IdempotencyService,
    private readonly settings: SettingsService,
    private readonly customers: CustomersService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly scheduler: RefundJobScheduler,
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
        const order = await this.lifecycle.lockForRefund(target.id);
        // A deletion holds this order row until it commits, so after the wait the status read here
        // is final; no lock is taken on the customer, so the order of locks is unchanged.
        if ((await this.customers.findById(order.customerId))?.status === 'deleted') {
          throw new NotFoundError('Order not found.');
        }
        const refusal = refundRequestRefusal({
          orderStatus: order.status,
          hasActiveRefund: (await this.repository.findActiveByOrder(order.id)) !== undefined,
          paidAt: order.paidAt,
          now: order.now,
          windowDays,
        });
        if (refusal) throw new RefundRefusedError(refusal);

        const refund = await this.repository.insert({
          orderId: order.id,
          customerId: order.customerId,
          amountMinor: order.totalMinor,
          currency: order.currency,
        });
        await this.audit.record({
          action: 'refund.requested',
          actor: { type: 'customer', id: order.customerId },
          target: { type: 'order', id: order.id },
          metadata: {
            refundId: refund.id,
            amountMinor: refund.amountMinor,
            currency: refund.currency,
            ...originMetadata(context.origin),
          },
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

  refundedTotals(days: number | null): Promise<{ currency: Currency; totalMinor: number }[]> {
    return this.repository.refundedTotals(days);
  }

  /** Refunds still on their way (requested, approved, processing or failed). */
  countOpenFor(customerId: string): Promise<number> {
    return this.repository.countOpenFor(customerId);
  }

  /** Call it in the transaction of a deletion: the typed reason of a rejection may name the person. */
  removeReasonsOf(customerId: string): Promise<void> {
    return this.repository.replaceReasonsOf(customerId, DELETED_ACCOUNT_TEXT_REMOVED);
  }

  refundedTotalsFor(customerId: string): Promise<{ currency: Currency; totalMinor: number }[]> {
    return this.repository.refundedTotalsFor(customerId);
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

  async approve(id: string, actor: AuditActor, origin: RequestOrigin): Promise<AdminRefund> {
    const adminId = this.adminIdOf(actor);
    requireUuid(id, () => new RefundNotFoundError());
    const row = await this.transactions.run(async () => {
      const approved = await this.repository.approve(id, adminId);
      if (!approved) throw await this.refusalFor(id, 'approved');
      await this.audit.record({
        action: 'refund.approved',
        actor,
        target: { type: 'order', id: approved.orderId },
        metadata: {
          refundId: approved.id,
          changes: { status: { from: 'requested', to: 'approved' } },
          ...originMetadata(origin),
        },
      });
      return approved;
    });
    return this.toAdmin(row);
  }

  /** Rejects a refund and emails the customer the reason; the order stays `paid`. */
  async reject(
    id: string,
    reason: string,
    actor: AuditActor,
    origin: RequestOrigin,
  ): Promise<AdminRefund> {
    const adminId = this.adminIdOf(actor);
    requireUuid(id, () => new RefundNotFoundError());
    const row = await this.transactions.run(async () => {
      const rejected = await this.repository.reject(id, adminId, reason);
      if (!rejected) throw await this.refusalFor(id, 'rejected');
      await this.audit.record({
        action: 'refund.rejected',
        actor,
        target: { type: 'order', id: rejected.orderId },
        metadata: {
          refundId: rejected.id,
          reason,
          changes: {
            status: { from: 'requested', to: 'rejected' },
            rejectionReason: { from: null, to: reason },
          },
          ...originMetadata(origin),
        },
      });
      const customer = await this.customers.findById(rejected.customerId);
      await this.outbox.enqueue({
        type: 'refund_rejected',
        to: await this.lifecycle.findEmail(rejected.orderId),
        variables: {
          name: greetingNameOf(customer),
          orderId: orderReference(rejected.orderId),
          reason,
        },
        target: { type: 'order', id: rejected.orderId },
      });
      return rejected;
    });
    return this.toAdmin(row);
  }

  /** Moves a refund to `processing` with the picked outcome in one guarded update. */
  async simulate(
    id: string,
    outcome: RefundSimulatedOutcome,
    actor: AuditActor,
    origin: RequestOrigin,
  ): Promise<AdminRefund> {
    this.adminIdOf(actor);
    requireUuid(id, () => new RefundNotFoundError());
    const row = await this.transactions.run(async () => {
      const processing = await this.repository.startProcessing(id, outcome);
      if (!processing) throw await this.refusalFor(id, 'simulated');
      await this.audit.record({
        action: 'refund.processing',
        actor,
        target: { type: 'order', id: processing.orderId },
        metadata: {
          refundId: processing.id,
          simulate: outcome,
          attempt: processing.attempts,
          changes: {
            status: {
              from: processing.attempts > 1 ? 'refund_failed' : 'approved',
              to: 'processing',
            },
          },
          ...originMetadata(origin),
        },
      });
      return processing;
    });
    await this.scheduler.enqueue(row);
    return this.toAdmin(row);
  }

  private async refusalFor(id: string, action: string): Promise<Error> {
    const current = await this.repository.findById(id);
    if (!current) return new RefundNotFoundError();
    return new RefundInvalidTransitionError(current.status, action);
  }

  private async toAdmin(row: RefundRow): Promise<AdminRefund> {
    return toAdminRefund(row, (await this.customers.findById(row.customerId)) ?? undefined);
  }

  private adminIdOf(actor: AuditActor): string {
    if (actor.type !== 'admin' || !actor.id) throw new ForbiddenError('Admins only.');
    return actor.id;
  }

  private customerIdOf(principal: Principal): string {
    if (principal.kind !== 'customer') throw new RefundNotFoundError();
    return principal.id;
  }
}
