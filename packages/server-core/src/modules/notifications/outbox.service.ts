import { Injectable } from '@nestjs/common';
import type { AdminEmailListQuery, AuditTargetType, EmailType } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { DatabaseService, TransactionRunner } from '../database';
import { ConflictError, NotFoundError } from '../errors';
import { RequestContext } from '../logging';
import type { OutboxStatus } from './domain/outbox-status';
import { enqueueEmail, type EnqueueEmailInput } from './enqueue-email';
import type { OutboxRow } from './notifications.schema';
import { outboxTargetOf } from './outbox-target';
import { OutboxRepository } from './outbox.repository';

/** An outbox row as services and the admin see it. Never includes the rendered body. */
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

/**
 * The only way business code sends an email: write an outbox row inside the same transaction
 * as the change that caused it. Business code never talks to SMTP.
 */
@Injectable()
export class OutboxService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: OutboxRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /**
   * Adds a `pending` email. Call it inside `TransactionRunner.run` so it commits or rolls back
   * with the business change. Throws a validation error if the variables do not match the type.
   */
  async enqueue(input: EnqueueEmailInput): Promise<OutboxEntry> {
    const row = await enqueueEmail(this.database.db, {
      ...input,
      requestId: input.requestId ?? RequestContext.requestId(),
    });
    return toEntry(row);
  }

  /** Finds one outbox row by ID. */
  async findById(id: string): Promise<OutboxEntry | null> {
    const row = await this.repository.findById(id);
    return row ? toEntry(row) : null;
  }

  /** Failed emails, newest first, for the admin screen. */
  async listFailed(options: { limit?: number; offset?: number } = {}): Promise<OutboxEntry[]> {
    const rows = await this.repository.listByStatus(
      'failed',
      options.limit ?? 50,
      options.offset ?? 0,
    );
    return rows.map(toEntry);
  }

  /** One page of failed emails for the admin page (sorted and filtered here), and how many there are in all. */
  async pageFailed(query: AdminEmailListQuery): Promise<{ emails: OutboxEntry[]; total: number }> {
    const { rows, total } = await this.repository.pageFailed(query);
    return { emails: rows.map(toEntry), total };
  }

  /** How many emails are `failed` right now, whatever their type. */
  countFailed(): Promise<number> {
    return this.repository.countByStatus('failed');
  }

  /**
   * Moves a `failed` email back to `pending` so the relay queues it again. The rendered content
   * is kept, so the retry resends exactly the same email. Audited in the same transaction.
   */
  async retry(id: string, actor: AuditActor): Promise<OutboxEntry> {
    return this.transactions.run(async () => {
      const before = await this.repository.lockById(id);
      if (!before) throw new NotFoundError('Email not found.');
      if (before.status !== 'failed') {
        throw new ConflictError(`Only failed emails can be retried. This one is ${before.status}.`);
      }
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
