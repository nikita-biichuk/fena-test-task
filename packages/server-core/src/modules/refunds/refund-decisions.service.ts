import { Injectable } from '@nestjs/common';
import {
  orderReference,
  type AdminRefund,
  type RefundSimulatedOutcome,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type AuditActor, type RequestOrigin } from '../audit';
import { CustomersService, greetingNameOf } from '../customers';
import { TransactionRunner } from '../../infrastructure/database';
import { requireUuid } from '../../infrastructure/errors';
import { OutboxService } from '../notifications';
import { OrderLifecycleService } from '../orders';
import { RefundJobScheduler } from './processing/refund-job.scheduler';
import { RefundInvalidTransitionError, RefundNotFoundError } from './refunds.errors';
import { adminIdOf } from './refund-actor';
import { toAdminRefund } from './refunds.mapper';
import { RefundsRepository } from './refunds.repository';
import type { RefundRow } from './refunds.schema';

/** The admin's three decisions on a refund; each audits (a rejection also emails) in its own transaction. */
@Injectable()
export class RefundDecisionsService {
  constructor(
    private readonly repository: RefundsRepository,
    private readonly lifecycle: OrderLifecycleService,
    private readonly customers: CustomersService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly scheduler: RefundJobScheduler,
  ) {}

  async approve(id: string, actor: AuditActor, origin: RequestOrigin): Promise<AdminRefund> {
    const adminId = adminIdOf(actor);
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
    const adminId = adminIdOf(actor);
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
    adminIdOf(actor);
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
}
