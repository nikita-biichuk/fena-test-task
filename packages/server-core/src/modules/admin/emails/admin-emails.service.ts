import { Injectable } from '@nestjs/common';
import {
  normalizeEmail,
  type AdminEmailListQuery,
  type AdminEmailListResponse,
  type AdminEmailRetryAllBody,
  type AdminEmailRetryAllResponse,
  type AdminEmailRetryResponse,
  type AdminFailedEmail,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { requireUuid } from '../../../infrastructure/errors';
import { CustomersService } from '../../customers';
import { OutboxService, type OutboxEntry } from '../../notifications';

@Injectable()
export class AdminEmailsService {
  constructor(
    private readonly outbox: OutboxService,
    private readonly customers: CustomersService,
  ) {}

  async list(query: AdminEmailListQuery): Promise<AdminEmailListResponse> {
    const { items, nextCursor, prevCursor } = await this.outbox.pageFailed(query);
    const known = await this.customers.findManyByEmails(items.map((entry) => entry.to));
    const idByEmail = new Map(known.map((customer) => [customer.email, customer.id]));
    return {
      items: items.map((entry) =>
        toFailedEmail(entry, idByEmail.get(normalizeEmail(entry.to)) ?? null),
      ),
      nextCursor,
      prevCursor,
    };
  }

  /** Retries the oldest failed emails of the filter, up to the service's cap, one audit row each. */
  retryAll(body: AdminEmailRetryAllBody, actor: AuditActor): Promise<AdminEmailRetryAllResponse> {
    return this.outbox.retryAll(actor, body.type ? { type: body.type } : {});
  }

  /** 404 for an unknown ID, 409 if the row is not `failed`. */
  async retry(id: string, actor: AuditActor): Promise<AdminEmailRetryResponse> {
    requireUuid(id, 'Email not found.');
    const email = await this.outbox.retry(id, actor);
    return { email: { id: email.id, status: email.status } };
  }
}

function toFailedEmail(entry: OutboxEntry, customerId: string | null): AdminFailedEmail {
  return {
    id: entry.id,
    type: entry.type,
    to: entry.to,
    attempts: entry.attempts,
    lastError: entry.lastError,
    customerId,
    target: entry.target,
    createdAt: entry.createdAt.toISOString(),
    failedAt: entry.failedAt?.toISOString() ?? null,
  };
}
