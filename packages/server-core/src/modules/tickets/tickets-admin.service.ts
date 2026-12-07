import { Injectable } from '@nestjs/common';
import type {
  AdminTicket,
  AdminTicketCounts,
  AdminTicketListQuery,
  AdminTicketListResponse,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { CustomersService } from '../customers';
import { requireUuid, type DomainError } from '../../infrastructure/errors';
import { TransactionRunner } from '../../infrastructure/database';
import { closeRefusal, reopenRefusal } from './domain/ticket-state';
import {
  TicketAlreadyClosedError,
  TicketAnonymisedError,
  TicketChangedError,
  TicketNotClosedError,
  TicketNotFoundError,
} from './tickets.errors';
import { toAdminTicket, toAdminTicketSummary, type TicketSender } from './tickets.mapper';
import { TicketsRepository } from './tickets.repository';
import type { SupportTicketRow } from './tickets.schema';

/** What an admin does with tickets: list, read, close and reopen, each write audited. */
@Injectable()
export class TicketsAdminService {
  constructor(
    private readonly repository: TicketsRepository,
    private readonly customers: CustomersService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async list(query: AdminTicketListQuery): Promise<AdminTicketListResponse> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    const senders = await this.sendersOf(items);
    return {
      items: items.map((row) =>
        toAdminTicketSummary(row, row.customerId ? senders.get(row.customerId) : undefined),
      ),
      nextCursor,
      prevCursor,
    };
  }

  async get(id: string): Promise<AdminTicket> {
    return this.present(await this.require(id));
  }

  async countOpen(): Promise<AdminTicketCounts> {
    return { open: await this.repository.countOpen() };
  }

  /** 409 `TICKET_ALREADY_CLOSED` when it is not open. */
  async close(id: string, actor: AuditActor): Promise<AdminTicket> {
    return this.change(id, actor, 'ticket.closed', 'closed', async () => {
      const row = await this.repository.close(id);
      if (row) return row;
      const current = await this.require(id);
      throw refusalError(closeRefusal(current));
    });
  }

  /** 409 `TICKET_NOT_CLOSED` when it is open, `TICKET_ANONYMISED` when its text is gone. */
  async reopen(id: string, actor: AuditActor): Promise<AdminTicket> {
    return this.change(id, actor, 'ticket.reopened', 'open', async () => {
      const row = await this.repository.reopen(id);
      if (row) return row;
      const current = await this.require(id);
      throw refusalError(reopenRefusal(current));
    });
  }

  private change(
    id: string,
    actor: AuditActor,
    action: 'ticket.closed' | 'ticket.reopened',
    to: 'open' | 'closed',
    update: () => Promise<SupportTicketRow>,
  ): Promise<AdminTicket> {
    requireUuid(id, () => new TicketNotFoundError());
    return this.transactions.run(async () => {
      const row = await update();
      await this.audit.record({
        action,
        actor,
        target: { type: 'ticket', id },
        metadata: { changes: { status: { from: to === 'closed' ? 'open' : 'closed', to } } },
      });
      return this.present(row);
    });
  }

  private async require(id: string): Promise<SupportTicketRow> {
    requireUuid(id, () => new TicketNotFoundError());
    const row = await this.repository.findById(id);
    if (!row) throw new TicketNotFoundError();
    return row;
  }

  private async present(row: SupportTicketRow): Promise<AdminTicket> {
    const senders = await this.sendersOf([row]);
    return toAdminTicket(row, row.customerId ? senders.get(row.customerId) : undefined);
  }

  private async sendersOf(rows: SupportTicketRow[]): Promise<Map<string, TicketSender>> {
    const ids = rows.flatMap((row) => (row.customerId ? [row.customerId] : []));
    if (ids.length === 0) return new Map();
    const found = await this.customers.findManyByIds(ids);
    return new Map(
      found.map((customer) => [customer.id, { id: customer.id, name: customer.name }]),
    );
  }
}

function refusalError(
  refusal: 'TICKET_ALREADY_CLOSED' | 'TICKET_NOT_CLOSED' | 'TICKET_ANONYMISED' | null,
): DomainError {
  if (refusal === 'TICKET_ALREADY_CLOSED') return new TicketAlreadyClosedError();
  if (refusal === 'TICKET_ANONYMISED') return new TicketAnonymisedError();
  if (refusal === 'TICKET_NOT_CLOSED') return new TicketNotClosedError();
  return new TicketChangedError();
}
