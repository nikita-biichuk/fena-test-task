import { Injectable } from '@nestjs/common';
import {
  pageOf,
  type AdminEmailListQuery,
  type AdminEmailListResponse,
  type AdminEmailRetryResponse,
  type AdminFailedEmail,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { requireUuid } from '../../../infrastructure/errors';
import { OutboxService, type OutboxEntry } from '../../notifications';

/** The admin's view of failed emails, read from the outbox, and the retry. */
@Injectable()
export class AdminEmailsService {
  constructor(private readonly outbox: OutboxService) {}

  /** One page of outbox rows with status `failed` and their last error. */
  async list(query: AdminEmailListQuery): Promise<AdminEmailListResponse> {
    const { emails, total } = await this.outbox.pageFailed(query);
    return {
      emails: emails.map(toFailedEmail),
      ...pageOf(query, total),
    };
  }

  /** Moves a failed email back to `pending`. 404 for an unknown ID, 409 if the row is not `failed`. */
  async retry(id: string, actor: AuditActor): Promise<AdminEmailRetryResponse> {
    requireUuid(id, 'Email not found.');
    const email = await this.outbox.retry(id, actor);
    return { email: { id: email.id, status: email.status } };
  }
}

function toFailedEmail(entry: OutboxEntry): AdminFailedEmail {
  return {
    id: entry.id,
    type: entry.type,
    to: entry.to,
    attempts: entry.attempts,
    lastError: entry.lastError,
    target: entry.target,
    createdAt: entry.createdAt.toISOString(),
    failedAt: entry.failedAt?.toISOString() ?? null,
  };
}
