import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  isDeletedCustomerEmail,
  normalizeEmail,
  ticketReference,
  type CreateTicketRequest,
  type CreateTicketResponse,
} from '@fena-test-task/shared';
import type { RequestOrigin } from '../audit';
import type { Principal } from '../auth';
import { CustomersService } from '../customers';
import { OutboxService } from '../notifications';
import { CustomerOrdersService } from '../orders';
import { UnauthorizedError, ValidationError } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { RateLimiter } from '../../infrastructure/security';
import { mayQueueConfirmation, TICKET_EMAIL_WINDOW_MINUTES } from './domain/ticket-limits';
import { TicketEmailNotAllowedError, TicketOrderNeedsLoginError } from './tickets.errors';
import { TICKET_RATE_LIMITS, type TicketRateLimits } from './tickets.limits';
import { TicketsRepository } from './tickets.repository';
import type { SupportTicketRow } from './tickets.schema';

const CREATE_ENDPOINT = 'tickets.create';

const LIMIT_MESSAGE = 'Too many support messages. Try again later.';

interface CreateContext {
  idempotencyKey: string;
  origin: RequestOrigin;
}

/** Who sends a ticket, and the two keys that must never be shared between senders. */
interface Sender {
  email: string;
  customerId: string | null;
  scope: string;
  client: string;
}

/** Saves a support ticket from a customer or a guest. Nothing here reads a ticket back to its sender. */
@Injectable()
export class TicketsService {
  constructor(
    private readonly repository: TicketsRepository,
    private readonly customers: CustomersService,
    private readonly orders: CustomerOrdersService,
    private readonly outbox: OutboxService,
    private readonly idempotency: IdempotencyService,
    private readonly limiter: RateLimiter,
    @Inject(TICKET_RATE_LIMITS) private readonly limits: TicketRateLimits,
  ) {}

  /** Needs an `Idempotency-Key`; the creation limit is charged inside it, so a replay costs nothing. */
  async create(
    principal: Principal | undefined,
    body: CreateTicketRequest,
    context: CreateContext,
  ): Promise<IdempotentResult<CreateTicketResponse>> {
    const sender = await this.senderOf(principal, body, context.origin);
    if (body.orderId && !sender.customerId) throw new TicketOrderNeedsLoginError();

    return this.idempotency.execute<CreateTicketResponse>(
      { endpoint: CREATE_ENDPOINT, resourceId: sender.scope, key: context.idempotencyKey, body },
      async () => {
        const email = await this.lockSender(sender);
        if (body.orderId && principal?.kind === 'customer') {
          await this.orders.assertOwnedBy(body.orderId, principal);
        }
        await this.limiter.consume(
          [{ name: 'ticket-create', subject: sender.client, ...this.limits }],
          LIMIT_MESSAGE,
        );
        // The same address cannot slip past the confirmation cap with two requests at once.
        await this.repository.lockAddress(email);
        const ticket = await this.repository.insert({
          email,
          customerId: sender.customerId,
          orderId: body.orderId ?? null,
          subject: body.subject,
          message: body.message,
        });
        await this.confirm(ticket);
        return { status: 201, body: { reference: ticketReference(ticket.id) } };
      },
    );
  }

  // A deletion anonymises the tickets it can see, so a ticket written after it would keep the real
  // address. Sharing the customer lock makes a deletion wait for this one, or this one see it.
  private async lockSender(sender: Sender): Promise<string> {
    if (!sender.customerId) return sender.email;
    const customer = await this.customers.lockForLogin(sender.customerId);
    if (!customer || customer.status === 'deleted') throw new UnauthorizedError();
    return customer.email;
  }

  // The confirmation never carries the sender's text, so the form cannot send chosen words to
  // someone else's address; past the cap the ticket stays saved and no email is queued.
  private async confirm(ticket: SupportTicketRow): Promise<void> {
    const queued = await this.outbox.countQueuedTo(
      'support_ticket_received',
      ticket.email,
      TICKET_EMAIL_WINDOW_MINUTES,
    );
    if (!mayQueueConfirmation(queued)) return;
    await this.outbox.enqueue({
      type: 'support_ticket_received',
      to: ticket.email,
      variables: { ticketNumber: ticketReference(ticket.id) },
      target: { type: 'ticket', id: ticket.id },
    });
  }

  // The email of a logged in sender is the account's, never the request's. An admin session on a
  // shop page sends as a guest: an admin has no customer record to link.
  private async senderOf(
    principal: Principal | undefined,
    body: CreateTicketRequest,
    origin: RequestOrigin,
  ): Promise<Sender> {
    if (principal?.kind === 'customer') {
      const customer = await this.customers.findById(principal.id);
      if (!customer || customer.status === 'deleted') throw new UnauthorizedError();
      const id = `customer:${customer.id}`;
      return { email: customer.email, customerId: customer.id, scope: id, client: id };
    }
    if (!body.email) {
      throw new ValidationError([{ path: 'email', message: 'Enter your email address.' }]);
    }
    const email = normalizeEmail(body.email);
    if (isDeletedCustomerEmail(email)) throw new TicketEmailNotAllowedError();
    const ip = origin.ip ?? 'unknown';
    // Hashed with the address, so one guest can neither replay another's key nor read back their number.
    const scope = `guest:${createHash('sha256').update(`${email}|${ip}`).digest('hex')}`;
    return { email, customerId: null, scope, client: `ip:${ip}` };
  }
}
