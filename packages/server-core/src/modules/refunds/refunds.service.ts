import { Injectable } from '@nestjs/common';
import {
  CUSTOMER_LIST_PAGE_SIZE,
  takePage,
  orderReference,
  type Currency,
  type AdminRefund,
  type AdminRefundListQuery,
  type AdminRefundListResponse,
  type OrderRefundResponse,
  type RefundListResponse,
  type RefundResponse,
  type RefundSimulatedOutcome,
  pageOf,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type AuditActor, type RequestOrigin } from '../audit';
import type { Principal } from '../auth';
import { CustomersService, greetingNameOf } from '../customers';
import { TransactionRunner } from '../../infrastructure/database';
import { ForbiddenError, requireUuid } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { OutboxService } from '../notifications';
import { OrderLifecycleService } from '../orders';
import { SettingsService } from '../settings';
import { refundRequestRefusal } from './domain/refund-request';
import { RefundJobScheduler } from './refund-job.scheduler';
import {
  RefundInvalidTransitionError,
  RefundNotFoundError,
  RefundRefusedError,
} from './refunds.errors';
import { toAdminRefund, toCustomerRefund } from './refunds.mapper';
import { RefundsRepository } from './refunds.repository';
import type { RefundRow } from './refunds.schema';

/** The endpoint name refund request idempotency keys are scoped to (together with the order). */
export const REFUND_REQUEST_ENDPOINT = 'orders.refund';

/** What `RefundsService.request` needs to know about the request. */
export interface RefundRequestContext {
  idempotencyKey: string;
  origin: RequestOrigin;
}

/**
 * Everything a person does to a refund: the customer asks, an admin approves or rejects it and
 * picks the simulated outcome. The worker finishes it (`RefundProcessingService`). Every change
 * is a guarded update and writes its audit row (and for a rejection its email) in the same
 * transaction.
 */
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

  /**
   * A customer asks for a full refund of their own paid order. Order of events: the order must be
   * the customer's (else 404); `refundWindowDays` is read now (the current setting); the
   * idempotency key is claimed before any work (scoped per endpoint and order, 24 hours, 409
   * while the first request runs); then one transaction locks the order row, checks that the
   * order is paid, has no open or completed refund and is inside the window (409 with the
   * reason), inserts the refund as `requested` with the order's stored total and audits it. The
   * database refuses a second non rejected refund for the order even if this check were skipped.
   */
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
      // The idempotency service runs this inside one transaction with the stored response.
      async () => {
        const order = await this.lifecycle.lockForRefund(target.id);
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

  /** One page (50) of the logged in customer's refund requests, newest first. */
  async listMine(principal: Principal, page = 1): Promise<RefundListResponse> {
    const customerId = this.customerIdOf(principal);
    const rows = await this.repository.listForCustomer(
      customerId,
      CUSTOMER_LIST_PAGE_SIZE + 1,
      (page - 1) * CUSTOMER_LIST_PAGE_SIZE,
    );
    const { items, hasMore } = takePage(rows);
    return { refunds: items.map(toCustomerRefund), hasMore };
  }

  /** The refund to show on the order page of the customer's own order: its open or completed one, else the latest rejected, else none. */
  async findForOrder(orderId: string, principal: Principal): Promise<OrderRefundResponse> {
    const target = await this.lifecycle.findRefundTarget(orderId, principal);
    const row = await this.repository.findLatestByOrder(target.id);
    return { refund: row ? toCustomerRefund(row) : null };
  }

  /** The refund of one order for the admin order page: its open or completed one, else the latest rejected, else none. */
  async findForOrderAdmin(orderId: string): Promise<AdminRefund | null> {
    const row = await this.repository.findLatestByOrder(orderId);
    return row ? this.toAdmin(row) : null;
  }

  /** What was refunded per currency in the last `days` days (null is all time), for the dashboard. */
  refundedTotals(days: number | null): Promise<{ currency: Currency; totalMinor: number }[]> {
    return this.repository.refundedTotals(days);
  }

  /** One page of the admin queue with each refund's customer. */
  async listForAdmin(query: AdminRefundListQuery): Promise<AdminRefundListResponse> {
    const { rows, total } = await this.repository.listForAdmin(query);
    const customers = await this.customers.findManyByIds(rows.map((row) => row.customerId));
    const byId = new Map(customers.map((customer) => [customer.id, customer]));
    return {
      refunds: rows.map((row) => toAdminRefund(row, byId.get(row.customerId))),
      ...pageOf(query, total),
    };
  }

  /** An admin approves a requested refund. Nothing is sent to the provider yet. */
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

  /**
   * An admin rejects a requested refund with a reason. The order stays `paid`, the customer may
   * ask again, and the customer gets the reason by email (an outbox row in this transaction).
   */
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

  /**
   * An admin clicks Simulate refund success or failure on an approved refund, or on one whose
   * attempt failed (a retry). One guarded update moves it to `processing` and stores the picked
   * outcome on the row; after it commits the job is queued. The worker (or, if the job is lost,
   * the sweeper) reads the outcome from the row and finishes the refund.
   */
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
          // A refund enters `processing` from `approved` (first attempt) or `refund_failed` (a retry).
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

  /** 404 when the refund does not exist, else 409 because its status does not allow the action. */
  private async refusalFor(id: string, action: string): Promise<Error> {
    const current = await this.repository.findById(id);
    if (!current) return new RefundNotFoundError();
    return new RefundInvalidTransitionError(current.status, action);
  }

  private async toAdmin(row: RefundRow): Promise<AdminRefund> {
    return toAdminRefund(row, (await this.customers.findById(row.customerId)) ?? undefined);
  }

  private adminIdOf(actor: AuditActor): string {
    // The controllers use `AdminGuard`, so this only fails for a wiring mistake.
    if (actor.type !== 'admin' || !actor.id) throw new ForbiddenError('Admins only.');
    return actor.id;
  }

  private customerIdOf(principal: Principal): string {
    // The controllers use `CustomerGuard`, so this only fails for a wiring mistake.
    if (principal.kind !== 'customer') throw new RefundNotFoundError();
    return principal.id;
  }
}
