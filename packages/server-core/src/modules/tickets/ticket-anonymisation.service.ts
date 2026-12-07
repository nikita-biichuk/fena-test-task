import { Injectable } from '@nestjs/common';
import { deletedCustomerEmail } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import {
  DatabaseService,
  purgeInBatches,
  TransactionRunner,
  type AgedPurgeOptions,
} from '../../infrastructure/database';
import { TicketsRepository } from './tickets.repository';
import type { SupportTicketRow } from './tickets.schema';

/** Removes the personal data of tickets, for an account deletion and for the retention sweep. */
@Injectable()
export class TicketAnonymisationService {
  constructor(
    private readonly repository: TicketsRepository,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
  ) {}

  /**
   * Call it in the deletion's transaction after the customer row is locked: the tickets of the
   * customer and the ones carrying their address lose their text and address and are closed.
   */
  async anonymiseFor(customerId: string, email: string, actor: AuditActor): Promise<number> {
    if (!this.database.inTransaction) {
      throw new Error('Tickets can only be anonymised inside a transaction.');
    }
    const rows = await this.repository.lockHoldingTextOf(customerId, email);
    for (const row of rows) await this.anonymise(row, deletedCustomerEmail(customerId), actor);
    return rows.length;
  }

  /** Anonymises closed tickets older than `olderThanDays`, a batch a transaction, and counts them. */
  anonymiseClosed(options: AgedPurgeOptions): Promise<number> {
    return purgeInBatches(
      (batchSize) =>
        this.transactions.run(async () => {
          const rows = await this.repository.lockExpired(options.olderThanDays, batchSize);
          // No account is deleted here, so the placeholder is unique by the ticket's own ID.
          for (const row of rows) {
            await this.anonymise(row, deletedCustomerEmail(row.id), { type: 'system' });
          }
          return rows.length;
        }),
      options,
    );
  }

  // The close is unconditional: the row is locked, so the status read here is the one it leaves.
  private async anonymise(
    row: SupportTicketRow,
    placeholderEmail: string,
    actor: AuditActor,
  ): Promise<void> {
    await this.repository.anonymise(row.id, placeholderEmail);
    await this.audit.record({
      action: 'ticket.anonymised',
      actor,
      target: { type: 'ticket', id: row.id },
      metadata: { changes: { status: { from: row.status, to: 'closed' } } },
    });
  }
}
