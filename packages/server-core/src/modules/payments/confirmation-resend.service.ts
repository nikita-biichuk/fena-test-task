import { Injectable } from '@nestjs/common';
import { isDeletedCustomerEmail } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { CustomersService, greetingNameOf } from '../customers';
import { ApiConfig } from '../../infrastructure/config';
import { TransactionRunner } from '../../infrastructure/database';
import { EmailRecipientDeletedError, OutboxService } from '../notifications';
import { OrderLifecycleService } from '../orders';
import { confirmationEmailVariables } from './domain/confirmation-email';

/** Sends the confirmation of a paid order again, for an admin whose customer says it never arrived. */
@Injectable()
export class ConfirmationResendService {
  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly customers: CustomersService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly config: ApiConfig,
  ) {}

  /**
   * Queues one more `order_confirmation` row to the address on the order. The order row is locked,
   * so a deletion of the customer either finished first (the address is then the placeholder and
   * the resend is refused) or waits for this, and then rewrites the row queued here.
   */
  async resend(orderId: string, actor: AuditActor): Promise<void> {
    await this.transactions.run(async () => {
      const locked = await this.lifecycle.lockForConfirmation(orderId);
      if (isDeletedCustomerEmail(locked.email)) throw new EmailRecipientDeletedError();
      const [order, customer] = await Promise.all([
        this.lifecycle.readOrder(orderId),
        this.customers.findById(locked.customerId),
      ]);
      const queued = await this.outbox.enqueue({
        type: 'order_confirmation',
        to: locked.email,
        variables: confirmationEmailVariables(
          order,
          greetingNameOf(customer),
          this.config.webOrigins[0] as string,
        ),
        target: { type: 'order', id: orderId },
      });
      await this.audit.record({
        action: 'order.confirmation_resent',
        actor,
        target: { type: 'order', id: orderId },
        metadata: { emailType: 'order_confirmation', outboxId: queued.id },
      });
    });
  }
}
