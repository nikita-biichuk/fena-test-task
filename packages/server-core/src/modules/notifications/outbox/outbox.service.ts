import { Injectable } from '@nestjs/common';
import {
  isDeletedCustomerEmail,
  type AdminEmailListQuery,
  type AuditTargetType,
  type EmailType,
  type ListPage,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../../audit';
import { DatabaseService, TransactionRunner } from '../../../infrastructure/database';
import { ConflictError, NotFoundError } from '../../../infrastructure/errors';
import { RequestContext } from '../../../infrastructure/logging';
import type { OutboxStatus } from '../domain/outbox-status';
import { enqueueEmail, type EnqueueEmailInput } from './enqueue-email';
import type { OutboxRow } from '../notifications.schema';
import { EmailRecipientDeletedError } from './outbox.errors';
import { outboxTargetOf } from './outbox-target';
import { OutboxAnonymisationRepository, type OutboxOwner } from './outbox-anonymisation.repository';
import { OutboxRepository } from './outbox.repository';

/** Never includes the rendered body. */
export interface OutboxEntry {
  id: string;
  type: EmailType;
  to: string;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  target: { type: AuditTargetType; id: string } | null;
  createdAt: Date;
  sentAt: Date | null;
  failedAt: Date | null;
}

/** Writes the outbox row in the transaction of the change; business code never talks to SMTP. */
@Injectable()
export class OutboxService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: OutboxRepository,
    private readonly anonymisation: OutboxAnonymisationRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** Writes an outbox row; call it inside `TransactionRunner.run`. */
  async enqueue(input: EnqueueEmailInput): Promise<OutboxEntry> {
    const row = await enqueueEmail(this.database.db, {
      ...input,
      requestId: input.requestId ?? RequestContext.requestId(),
    });
    return toEntry(row);
  }

  async pageFailed(query: AdminEmailListQuery): Promise<ListPage<OutboxEntry>> {
    const { items, nextCursor, prevCursor } = await this.repository.pageFailed(query);
    return { items: items.map(toEntry), nextCursor, prevCursor };
  }

  /** Call it in the transaction of the deletion: recipient, variables and stored bodies of the person's rows. */
  anonymiseFor(owner: OutboxOwner, anonymous: { email: string; name: string }): Promise<number> {
    return this.anonymisation.anonymise(owner, anonymous);
  }

  /** Whether an email of this type about this target was queued at or after `since`. */
  hasQueuedSince(
    type: EmailType,
    target: { type: AuditTargetType; id: string },
    since: Date,
  ): Promise<boolean> {
    return this.repository.existsSince(type, target, since);
  }

  countFailed(): Promise<number> {
    return this.repository.countByStatus('failed');
  }

  /** The rendered content is kept, so the retry resends exactly the same email. */
  async retry(id: string, actor: AuditActor): Promise<OutboxEntry> {
    return this.transactions.run(async () => {
      const before = await this.repository.lockById(id);
      if (!before) throw new NotFoundError('Email not found.');
      if (before.status !== 'failed') {
        throw new ConflictError(`Only failed emails can be retried. This one is ${before.status}.`);
      }
      // The placeholder cannot receive mail, so a retry would only fail into the dead letter queue again.
      if (isDeletedCustomerEmail(before.toEmail)) throw new EmailRecipientDeletedError();
      const row = await this.repository.resetFailed(id);
      if (!row) throw new ConflictError('Only failed emails can be retried.');
      await this.audit.record({
        action: 'notification.email_retried',
        actor,
        target: outboxTargetOf(row) ?? { type: 'email', id: row.id },
        metadata: {
          changes: {
            status: { from: before.status, to: row.status },
            attempts: { from: before.attempts, to: row.attempts },
          },
        },
      });
      return toEntry(row);
    });
  }
}

function toEntry(row: OutboxRow): OutboxEntry {
  return {
    id: row.id,
    type: row.type as EmailType,
    to: row.toEmail,
    status: row.status as OutboxStatus,
    attempts: row.attempts,
    lastError: row.lastError,
    target: outboxTargetOf(row),
    createdAt: row.createdAt,
    sentAt: row.sentAt,
    failedAt: row.failedAt,
  };
}
