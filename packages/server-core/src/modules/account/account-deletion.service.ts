import { Injectable } from '@nestjs/common';
import { DELETED_CUSTOMER_NAME, normalizeEmail } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { SessionService } from '../auth';
import { CouponsService } from '../coupons';
import { CustomerLifecycleService, CustomersService, type CustomerRecord } from '../customers';
import { OutboxService } from '../notifications';
import { CustomerOrdersService } from '../orders';
import { CustomerRefundsService } from '../refunds';
import { TicketAnonymisationService } from '../tickets';
import { TransactionRunner } from '../../infrastructure/database';
import { IdempotencyService } from '../../infrastructure/idempotency';
import {
  AccountEmailMismatchError,
  CustomerHasOpenRefundError,
  CustomerHasPendingOrderError,
} from './account.errors';

interface DeletionOptions {
  /** The email the customer typed to confirm; the admin's delete sends none. */
  confirmEmail?: string;
}

/**
 * Anonymises an account, for the customer and for the admin: the personal data goes, the orders,
 * payments, refunds, amounts and counters stay for the books.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly audit: AuditService,
    private readonly customers: CustomersService,
    private readonly lifecycle: CustomerLifecycleService,
    private readonly orders: CustomerOrdersService,
    private readonly refunds: CustomerRefundsService,
    private readonly coupons: CouponsService,
    private readonly outbox: OutboxService,
    private readonly sessions: SessionService,
    private readonly idempotency: IdempotencyService,
    private readonly tickets: TicketAnonymisationService,
    private readonly transactions: TransactionRunner,
  ) {}

  // Lock order of every flow on existing orders: the order rows first, then the customer. A flow
  // that holds an order and waits for the customer (payment counters) then never waits on this one.
  // The checks run after the customer lock, so an order placed meanwhile is seen.
  async delete(
    customerId: string,
    actor: AuditActor,
    options: DeletionOptions = {},
  ): Promise<CustomerRecord> {
    return this.transactions.run(async () => {
      const orderIds = await this.orders.lockAll(customerId);
      const current = await this.customers.lockForEdit(customerId);
      if (
        options.confirmEmail !== undefined &&
        normalizeEmail(options.confirmEmail) !== current.email
      ) {
        throw new AccountEmailMismatchError();
      }
      const pendingOrderId = await this.orders.findPendingId(customerId);
      if (pendingOrderId) throw new CustomerHasPendingOrderError(pendingOrderId, 'deletion', actor);
      if ((await this.refunds.countOpenFor(customerId)) > 0) {
        throw new CustomerHasOpenRefundError(actor);
      }

      const deleted = await this.lifecycle.markDeleted(customerId, actor);
      await this.orders.anonymiseEmails(customerId, deleted.email);
      await this.outbox.anonymiseFor(
        { customerId, orderIds, emails: [current.email] },
        { email: deleted.email, name: DELETED_CUSTOMER_NAME },
      );
      // The one exception to the append only log: the old name, email and suspension reason that
      // earlier rows still hold go, the rows and everything else in them stay.
      await this.audit.redactPersonalData(customerId);
      await this.refunds.removeReasonsOf(customerId);
      await this.coupons.removeAssignmentsOf(customerId);
      // Locked after the customer row; a ticket never blocks the deletion.
      await this.tickets.anonymiseFor(customerId, current.email, actor);
      // The stored answers of a placed or paid order hold the old email for up to a day.
      await this.idempotency.discardCompleted([customerId, ...orderIds]);
      await this.sessions.revokeAll({ kind: 'customer', id: customerId });
      return deleted;
    });
  }
}
