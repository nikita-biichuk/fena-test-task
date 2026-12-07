import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DELETED_ACCOUNT_TEXT_REMOVED,
  IDEMPOTENCY_KEY_HEADER,
  adminTicketCountsSchema,
  adminTicketListResponseSchema,
  adminTicketResponseSchema,
  createTicketResponseSchema,
  deletedCustomerEmail,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedEmailTemplates } from '../../src/modules/notifications';
import { seedSettings } from '../../src/modules/settings';
import { TICKET_RATE_LIMITS } from '../../src/modules/tickets';

type Body = Record<string, unknown>;

describe('support tickets', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let adminId: string;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const admin = (verb: 'get' | 'post' | 'delete', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const send = (body: Body, options: { cookie?: string; key?: string; ip?: string } = {}) => {
    const request = shop
      .http()
      .post('/api/tickets')
      .set('X-Forwarded-For', options.ip ?? shop.freshIp())
      .set(IDEMPOTENCY_KEY_HEADER, options.key ?? randomUUID());
    return (options.cookie ? request.set('Cookie', options.cookie) : request).send(body);
  };
  const guestBody = (overrides: Body = {}): Body => ({
    subject: 'Where is my order?',
    message: 'It has been a week.\nPlease help.',
    email: `Guest-${randomUUID()}@Example.com`,
    ...overrides,
  });
  const created = async (response: ReturnType<typeof send>) =>
    createTicketResponseSchema.parse((await response.expect(201)).body).reference;
  const ticketRow = async (reference: string) =>
    (
      await shop.query('select * from support_tickets where upper(left(id::text, 8)) = $1', [
        reference.slice(2),
      ])
    )[0];
  const ticketsOf = (email: string) =>
    shop.query('select * from support_tickets where email = $1 order by created_at', [email]);
  const confirmations = (email: string) =>
    shop.query(
      `select * from email_outbox where type = 'support_ticket_received' and to_email = $1`,
      [email],
    );
  const auditRows = (action: string, ticketId: string) =>
    shop.query(`select * from audit_logs where action = $1 and target_id = $2`, [action, ticketId]);

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('sending as a guest', () => {
    it('saves an open ticket, numbers it like an order and queues a confirmation that repeats nothing', async () => {
      const body = guestBody();
      const reference = await created(send(body));

      expect(reference).toMatch(/^T-[0-9A-F]{8}$/);
      const row = await ticketRow(reference);
      const email = (body.email as string).toLowerCase();
      expect(row).toMatchObject({
        status: 'open',
        email,
        customer_id: null,
        order_id: null,
        subject: 'Where is my order?',
        message: 'It has been a week.\nPlease help.',
        closed_at: null,
        anonymised_at: null,
      });
      const [mail] = await confirmations(email);
      expect(mail.variables).toEqual({ ticketNumber: reference });
      expect(JSON.stringify(mail)).not.toContain('week');
      expect(JSON.stringify(mail)).not.toContain('Where is my order');
    });

    it('needs an Idempotency-Key and a valid email, and refuses the placeholder of a deleted account with 422', async () => {
      const missing = await shop
        .http()
        .post('/api/tickets')
        .set('X-Forwarded-For', shop.freshIp())
        .send(guestBody());
      expect(missing.status).toBe(400);
      expect(problem(missing).code).toBe('IDEMPOTENCY_KEY_REQUIRED');

      const noEmail = await send({ subject: 'Hi', message: 'Hello' });
      expect(noEmail.status).toBe(400);
      expect(problem(noEmail).errors?.[0]?.path).toBe('email');

      expect((await send(guestBody({ email: 'not-an-email' }))).status).toBe(400);

      const placeholder = await send(guestBody({ email: deletedCustomerEmail(randomUUID()) }));
      expect(placeholder.status).toBe(422);
      expect(problem(placeholder).code).toBe('TICKET_EMAIL_NOT_ALLOWED');
    });

    it('holds the subject and message to their limits', async () => {
      expect((await send(guestBody({ subject: 'a'.repeat(121) }))).status).toBe(400);
      expect((await send(guestBody({ message: 'a'.repeat(2001) }))).status).toBe(400);
      expect((await send(guestBody({ subject: '   ' }))).status).toBe(400);
      await created(send(guestBody({ subject: 'a'.repeat(120), message: 'b'.repeat(2000) })));
    });

    it('refuses an order link from a guest', async () => {
      const response = await send(guestBody({ orderId: randomUUID() }));
      expect(response.status).toBe(422);
      expect(problem(response).code).toBe('TICKET_ORDER_NEEDS_LOGIN');
    });

    it('saves one ticket for a repeated key, refuses the key with another body, and keeps keys of two guests apart', async () => {
      const body = guestBody();
      const key = randomUUID();
      const ip = shop.freshIp();
      const first = await send(body, { key, ip }).expect(201);
      const again = await send(body, { key, ip }).expect(201);
      expect(again.headers['idempotent-replayed']).toBe('true');
      expect(again.body).toEqual(first.body);
      expect(await ticketsOf((body.email as string).toLowerCase())).toHaveLength(1);

      const other = await send({ ...body, subject: 'Changed' }, { key, ip });
      expect(other.status).toBe(422);
      expect(problem(other).code).toBe('IDEMPOTENCY_KEY_REUSED');

      // The same key from another address and another IP is a new request, never a replay.
      const stranger = guestBody();
      const strangerResponse = await send(stranger, { key }).expect(201);
      expect(strangerResponse.body).not.toEqual(first.body);
      expect(await ticketsOf((stranger.email as string).toLowerCase())).toHaveLength(1);
    });

    it('lets a suspended customer, who cannot log in, write as a guest', async () => {
      const customer = await shop.newCustomer();
      await shop.query(
        `update customers set status = 'suspended', suspended_at = now(), suspension_reason = 'x' where id = $1`,
        [customer.id],
      );
      const reference = await created(send(guestBody({ email: customer.email })));
      const row = await ticketRow(reference);
      expect(row.customer_id).toBeNull();
      expect(row.email).toBe(customer.email);
    });

    it('has no customer facing route that reads a ticket back', async () => {
      const reference = await created(send(guestBody()));
      const row = await ticketRow(reference);
      for (const path of [`/api/tickets/${row.id}`, '/api/tickets']) {
        const response = await shop.http().get(path).set('X-Forwarded-For', shop.freshIp());
        expect(response.status).toBe(404);
      }
    });
  });

  describe('sending logged in', () => {
    it('takes the email from the session, links the customer and one of their own orders, and ignores a sent email', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      const product = await shop.newProduct({ inStock: 5 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);

      const reference = await created(
        send(
          {
            subject: 'My order',
            message: 'Please check it.',
            email: 'someone@else.example',
            orderId: placed.order.id,
          },
          { cookie },
        ),
      );

      const row = await ticketRow(reference);
      expect(row).toMatchObject({
        email: customer.email,
        customer_id: customer.id,
        order_id: placed.order.id,
      });
      expect(await confirmations('someone@else.example')).toHaveLength(0);
      expect(await confirmations(customer.email)).toHaveLength(1);
    });

    it("answers 404 for another customer's order or an unknown one, and saves nothing", async () => {
      const customer = await shop.newCustomer();
      const stranger = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      const product = await shop.newProduct({ inStock: 5 });
      const strangerOrder = await shop.placeOrder(stranger, [
        { productId: product.id, quantity: 1 },
      ]);

      for (const orderId of [strangerOrder.order.id, randomUUID()]) {
        const response = await send({ subject: 'Not mine', message: 'x', orderId }, { cookie });
        expect(response.status).toBe(404);
      }
      expect(await ticketsOf(customer.email)).toHaveLength(0);
    });

    it('saves nothing for a customer whose deletion commits while the send waits on their row', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      const deletion = await shop.database.pool.connect();
      try {
        await deletion.query('begin');
        await deletion.query('select id from customers where id = $1 for update', [customer.id]);
        let finished = false;
        const pending = send({ subject: 'Late', message: 'Too late' }, { cookie }).then(
          (response) => {
            finished = true;
            return response;
          },
        );
        await new Promise((resolve) => setTimeout(resolve, 600));
        expect(finished).toBe(false);
        await deletion.query(`update customers set status = 'deleted' where id = $1`, [
          customer.id,
        ]);
        await deletion.query('commit');
        expect((await pending).status).toBe(401);
      } finally {
        deletion.release();
      }
      expect(await ticketsOf(customer.email)).toHaveLength(0);
      expect(await confirmations(customer.email)).toHaveLength(0);
    });

    it('scopes the key to the customer: another customer with the same key gets their own ticket', async () => {
      const first = await shop.newCustomer();
      const second = await shop.newCustomer();
      const key = randomUUID();
      const body = { subject: 'Same words', message: 'Same words' };
      const a = await send(body, { cookie: await shop.sessionCookie('customer', first.id), key });
      const b = await send(body, { cookie: await shop.sessionCookie('customer', second.id), key });
      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      expect(b.body).not.toEqual(a.body);
    });
  });

  describe('limits', () => {
    it('queues at most 3 confirmations an hour to one address, still saving every ticket', async () => {
      const email = `capped-${randomUUID()}@example.com`;
      for (let sent = 0; sent < 5; sent += 1) await created(send(guestBody({ email })));
      expect(await ticketsOf(email)).toHaveLength(5);
      expect(await confirmations(email)).toHaveLength(3);

      // Counted by time: a confirmation older than an hour no longer counts.
      await shop.query(
        `update email_outbox set created_at = now() - interval '61 minutes' where to_email = $1`,
        [email],
      );
      await created(send(guestBody({ email })));
      expect(await confirmations(email)).toHaveLength(4);
    });

    it('does not cap the confirmations of two addresses together', async () => {
      const a = `cap-a-${randomUUID()}@example.com`;
      const b = `cap-b-${randomUUID()}@example.com`;
      for (let sent = 0; sent < 3; sent += 1) {
        await created(send(guestBody({ email: a })));
        await created(send(guestBody({ email: b })));
      }
      expect(await confirmations(a)).toHaveLength(3);
      expect(await confirmations(b)).toHaveLength(3);
    });

    it('limits creation per client with 429 and Retry-After, counting the session before the address', async () => {
      const limited = await createApiTestApp({
        customize: (builder) => {
          builder.overrideProvider(TICKET_RATE_LIMITS).useValue({ limit: 2, windowMs: 60_000 });
        },
      });
      try {
        const limitedShop = createShopHarness(limited);
        const post = (ip: string, cookie?: string) => {
          const request = limitedShop
            .http()
            .post('/api/tickets')
            .set('X-Forwarded-For', ip)
            .set(IDEMPOTENCY_KEY_HEADER, randomUUID());
          return (cookie ? request.set('Cookie', cookie) : request).send(guestBody());
        };
        // Not `freshIp`: the first app counted its own senders under the same keys in this Redis.
        const ip = '198.51.100.7';
        await post(ip).expect(201);
        await post(ip).expect(201);
        const refused = await post(ip);
        expect(refused.status).toBe(429);
        expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
        // Another address is another client.
        await post('198.51.100.8').expect(201);

        // A customer is counted by their session, not by the address they share with the guest above.
        const customer = await limitedShop.newCustomer();
        const cookie = await limitedShop.sessionCookie('customer', customer.id);
        await post(ip, cookie).expect(201);
        await post(ip, cookie).expect(201);
        expect((await post(ip, cookie)).status).toBe(429);
      } finally {
        await limited.close();
      }
    });
  });

  describe('the admin side', () => {
    it('lists open tickets by default, newest first, with the sender, and filters closed and all', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      await shop.query('delete from support_tickets');
      const guest = guestBody();
      const guestRef = await created(send(guest));
      const customerRef = await created(send({ subject: 'Hello', message: 'There' }, { cookie }));
      const closedRef = await created(send(guestBody({ subject: 'Closed one' })));
      const closed = await ticketRow(closedRef);
      await admin('post', `/api/admin/tickets/${closed.id}/close`).expect(200);

      const open = adminTicketListResponseSchema.parse(
        (await admin('get', '/api/admin/tickets').expect(200)).body,
      );
      expect(open.items.map((item) => item.reference)).toEqual([customerRef, guestRef]);
      expect(open.items[0]).toMatchObject({
        status: 'open',
        customer: { id: customer.id, name: 'Ada Buyer' },
        email: customer.email,
      });
      expect(open.items[1]).toMatchObject({ customer: null, orderId: null, anonymised: false });

      const onlyClosed = adminTicketListResponseSchema.parse(
        (await admin('get', '/api/admin/tickets?status=closed').expect(200)).body,
      );
      expect(onlyClosed.items.map((item) => item.reference)).toEqual([closedRef]);
      const all = adminTicketListResponseSchema.parse(
        (await admin('get', '/api/admin/tickets?status=all').expect(200)).body,
      );
      expect(all.items).toHaveLength(3);
      expect((await admin('get', '/api/admin/tickets?status=bogus')).status).toBe(400);
    });

    it('counts the open tickets', async () => {
      await shop.query('delete from support_tickets');
      await created(send(guestBody()));
      await created(send(guestBody()));
      const closedRef = await created(send(guestBody()));
      await admin('post', `/api/admin/tickets/${(await ticketRow(closedRef)).id}/close`).expect(
        200,
      );
      const counts = adminTicketCountsSchema.parse(
        (await admin('get', '/api/admin/tickets/counts').expect(200)).body,
      );
      expect(counts).toEqual({ open: 2 });
    });

    it('shows one ticket with its message and the linked order, and 404s an unknown one', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 5 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      const cookie = await shop.sessionCookie('customer', customer.id);
      const reference = await created(
        send(
          {
            subject: '<b>Hi</b>',
            message: '<script>x</script>\nline two',
            orderId: placed.order.id,
          },
          { cookie },
        ),
      );
      const row = await ticketRow(reference);

      const { ticket } = adminTicketResponseSchema.parse(
        (await admin('get', `/api/admin/tickets/${row.id}`).expect(200)).body,
      );
      expect(ticket).toMatchObject({
        reference,
        orderId: placed.order.id,
        subject: '<b>Hi</b>',
        message: '<script>x</script>\nline two',
        customer: { id: customer.id },
      });
      expect((await admin('get', `/api/admin/tickets/${randomUUID()}`)).status).toBe(404);
      expect((await admin('get', '/api/admin/tickets/not-a-uuid')).status).toBe(404);
    });

    it('closes and reopens through guarded updates, audits each with before and after, and refuses the wrong state with 409', async () => {
      const reference = await created(send(guestBody()));
      const { id } = await ticketRow(reference);

      const closed = adminTicketResponseSchema.parse(
        (await admin('post', `/api/admin/tickets/${id}/close`).expect(200)).body,
      );
      expect(closed.ticket).toMatchObject({ status: 'closed' });
      expect(closed.ticket.closedAt).not.toBeNull();
      const [closeAudit] = await auditRows('ticket.closed', id);
      expect(closeAudit).toMatchObject({
        category: 'ticket',
        actor_type: 'admin',
        actor_id: adminId,
        target_type: 'ticket',
        outcome: 'success',
      });
      expect(closeAudit.metadata.changes).toEqual({ status: { from: 'open', to: 'closed' } });

      const twice = await admin('post', `/api/admin/tickets/${id}/close`);
      expect(twice.status).toBe(409);
      expect(problem(twice).code).toBe('TICKET_ALREADY_CLOSED');
      expect(await auditRows('ticket.closed', id)).toHaveLength(1);

      const reopened = adminTicketResponseSchema.parse(
        (await admin('post', `/api/admin/tickets/${id}/reopen`).expect(200)).body,
      );
      expect(reopened.ticket).toMatchObject({ status: 'open', closedAt: null });
      const [reopenAudit] = await auditRows('ticket.reopened', id);
      expect(reopenAudit.metadata.changes).toEqual({ status: { from: 'closed', to: 'open' } });

      const reopenOpen = await admin('post', `/api/admin/tickets/${id}/reopen`);
      expect(reopenOpen.status).toBe(409);
      expect(problem(reopenOpen).code).toBe('TICKET_NOT_CLOSED');
      expect((await admin('post', `/api/admin/tickets/${randomUUID()}/close`)).status).toBe(404);
    });

    it('lets exactly one of two simultaneous closes win', async () => {
      const { id } = await ticketRow(await created(send(guestBody())));
      const results = await Promise.all([
        admin('post', `/api/admin/tickets/${id}/close`),
        admin('post', `/api/admin/tickets/${id}/close`),
      ]);
      expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
      expect(await auditRows('ticket.closed', id)).toHaveLength(1);
    });
  });

  describe('deleting an account', () => {
    it('anonymises the tickets of the customer and the ones carrying their address, closes the open ones and never blocks', async () => {
      const customer = await shop.newCustomer();
      const stranger = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      const strangerCookie = await shop.sessionCookie('customer', stranger.id);

      const ownOpen = await ticketRow(
        await created(send({ subject: 'Own open', message: 'Secret words' }, { cookie })),
      );
      const ownClosed = await ticketRow(
        await created(send({ subject: 'Own closed', message: 'More words' }, { cookie })),
      );
      await admin('post', `/api/admin/tickets/${ownClosed.id}/close`).expect(200);
      const closedAt = (await ticketRow(`T-${ownClosed.id.slice(0, 8).toUpperCase()}`)).closed_at;
      // A guest message typed with the same address, which has no customer link.
      const guestOpen = await ticketRow(
        await created(send(guestBody({ email: customer.email, subject: 'Guest open' }))),
      );
      const strangerTicket = await ticketRow(
        await created(send({ subject: 'Keep me', message: 'Kept' }, { cookie: strangerCookie })),
      );

      await shop
        .http()
        .delete('/api/account')
        .set('Cookie', cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({ email: customer.email })
        .expect(204);

      const placeholder = deletedCustomerEmail(customer.id);
      const after = async (id: string) =>
        (await shop.query('select * from support_tickets where id = $1', [id]))[0];
      for (const original of [ownOpen, ownClosed, guestOpen]) {
        expect(await after(original.id)).toMatchObject({
          email: placeholder,
          subject: DELETED_ACCOUNT_TEXT_REMOVED,
          message: DELETED_ACCOUNT_TEXT_REMOVED,
          status: 'closed',
          customer_id: original.customer_id,
        });
        expect((await after(original.id)).anonymised_at).not.toBeNull();
      }
      expect((await after(ownClosed.id)).closed_at).toEqual(closedAt);
      expect(await after(strangerTicket.id)).toMatchObject({
        subject: 'Keep me',
        status: 'open',
        anonymised_at: null,
      });

      const [openAudit] = await auditRows('ticket.anonymised', ownOpen.id);
      expect(openAudit).toMatchObject({ category: 'ticket', actor_type: 'customer' });
      expect(openAudit.metadata).toEqual({ changes: { status: { from: 'open', to: 'closed' } } });
      const [closedAudit] = await auditRows('ticket.anonymised', ownClosed.id);
      expect(closedAudit.metadata).toEqual({
        changes: { status: { from: 'closed', to: 'closed' } },
      });
      expect(await auditRows('ticket.anonymised', strangerTicket.id)).toHaveLength(0);
    });

    it('anonymises from the admin delete too, with the admin as the actor, and an anonymised ticket cannot reopen or be sent mail', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      const ticket = await ticketRow(
        await created(send({ subject: 'Hi', message: 'There' }, { cookie })),
      );

      await admin('delete', `/api/admin/customers/${customer.id}`).expect(200);

      const [audit] = await auditRows('ticket.anonymised', ticket.id);
      expect(audit).toMatchObject({ actor_type: 'admin', actor_id: adminId });
      const detail = adminTicketResponseSchema.parse(
        (await admin('get', `/api/admin/tickets/${ticket.id}`).expect(200)).body,
      );
      expect(detail.ticket).toMatchObject({
        status: 'closed',
        anonymised: true,
        subject: DELETED_ACCOUNT_TEXT_REMOVED,
        customer: { id: customer.id },
      });
      const reopen = await admin('post', `/api/admin/tickets/${ticket.id}/reopen`);
      expect(reopen.status).toBe(409);
      expect(problem(reopen).code).toBe('TICKET_ANONYMISED');
    });
  });
});
