import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { problemDetailsSchema } from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { browserRequest } from '../helpers/http';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { captureLogLines } from '../helpers/log-capture';
import { MailpitClient } from '../helpers/mailpit';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import {
  AdminGuard,
  AuthModule,
  CurrentPrincipal,
  CustomerGuard,
  SESSION_COOKIE_NAME,
  assertOwnedBy,
  type Principal,
} from '../../src/modules/auth';
import { CustomersService } from '../../src/modules/customers';
import { DatabaseService, createDatabase } from '../../src/infrastructure/database';
import { LOG_DESTINATION } from '../../src/infrastructure/logging';
import { OutboxRelayService, seedEmailTemplates } from '../../src/modules/notifications';

// Stand ins for the endpoints later specs add: a customer endpoint, an admin endpoint, and a
// customer resource that belongs to one customer.
const ORDERS: Record<string, { id: string; customerId: string }> = {};

@Controller('probe')
class ProbeController {
  @Get('customer-only')
  @UseGuards(CustomerGuard)
  customerOnly(@CurrentPrincipal() principal: Principal) {
    return { kind: principal.kind, id: principal.id };
  }

  @Get('admin-only')
  @UseGuards(AdminGuard)
  adminOnly(@CurrentPrincipal() principal: Principal) {
    return { kind: principal.kind, id: principal.id };
  }

  @Get('orders/:id')
  @UseGuards(CustomerGuard)
  order(@Param('id') id: string, @CurrentPrincipal() principal: Principal) {
    return assertOwnedBy(ORDERS[id], principal, 'Order not found.');
  }
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

// The floor of the link request (LOGIN_LINK_MIN_DURATION_MS in the auth module).
const MIN_LINK_DURATION_MS = 400;

describe('auth: magic links, sessions and guards', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let mailpit: MailpitClient;
  let database: DatabaseService;
  let customers: CustomersService;
  let relay: OutboxRelayService;
  const { destination, lines: logLines } = captureLogLines();
  const extraApps: INestApplicationContext[] = [];
  const issuedTokens: string[] = [];
  let ipCounter = 0;

  const http = () => browserRequest(api.getHttpServer());
  // TRUST_PROXY=true below, so a test picks its own client IP and the per IP limit stays out of the way.
  const freshIp = () => `10.1.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  const query = async (sql: string, params: unknown[] = []) =>
    (await database.pool.query(sql, params)).rows;
  const count = async (sql: string, params: unknown[] = []): Promise<number> =>
    Number((await query(sql, params))[0]?.n);

  const newCustomer = async (country: 'GB' | 'IE' = 'GB') => {
    const email = `buyer-${randomUUID()}@example.com`;
    const customer = await customers.upsertByEmail({
      name: 'Ada Buyer',
      email,
      deliveryCountry: country,
      orderCurrency: country === 'GB' ? 'GBP' : 'EUR',
    });
    return { ...customer, email };
  };

  const askForLink = (
    kind: 'customer' | 'admin',
    email: string,
    options: { ip?: string; next?: string } = {},
  ) =>
    http()
      .post(`/api/auth/${kind}/login-link`)
      .set('X-Forwarded-For', options.ip ?? freshIp())
      .send({ email, ...(options.next ? { next: options.next } : {}) });

  /** Requests a link, waits for the email in Mailpit and returns the link and its token. */
  const receiveLink = async (kind: 'customer' | 'admin', email: string, next?: string) => {
    // An address that got links before (the seeded admin) already has messages, so wait for one more.
    const before = (await mailpit.messagesTo(email)).length;
    await askForLink(kind, email, next ? { next } : {}).expect(202);
    await relay.run();
    const [message] = await mailpit.waitForMessages(email, before + 1);
    const full = await mailpit.message(message!.ID);
    const href = /href="([^"]+)"/.exec(full.HTML)?.[1];
    if (!href) throw new Error('The email has no link');
    const link = new URL(href.replaceAll('&amp;', '&'));
    const token = new URLSearchParams(link.hash.slice(1)).get('token') as string;
    issuedTokens.push(token);
    return { link, token, subject: message!.Subject };
  };

  const openSession = (kind: 'customer' | 'admin', token: string) =>
    http().post(`/api/auth/${kind}/session`).send({ token });

  const cookieOf = (response: request.Response): string => {
    const header = (response.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) =>
      c.startsWith(`${SESSION_COOKIE_NAME}=`),
    );
    if (!header) throw new Error('No session cookie was set');
    return (header.split(';')[0] as string).slice(SESSION_COOKIE_NAME.length + 1);
  };

  const logIn = async (kind: 'customer' | 'admin', email: string) => {
    const { token } = await receiveLink(kind, email);
    const response = await openSession(kind, token).expect(200);
    return { cookie: `${SESSION_COOKIE_NAME}=${cookieOf(response)}`, response, token };
  };

  const adminEmail = 'seed-admin@example.com';

  beforeAll(async () => {
    environment = await createTestEnvironment({
      LOG_LEVEL: 'info',
      AUTH_LOG_MAGIC_LINKS: 'false',
      TRUST_PROXY: 'true',
    });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp({
      extra: { imports: [AuthModule], controllers: [ProbeController] },
      customize: (builder) => builder.overrideProvider(LOG_DESTINATION).useValue(destination),
    });
    worker = await createWorkerTestApp();
    database = api.get(DatabaseService);
    customers = api.get(CustomersService);
    relay = worker.get(OutboxRelayService);
    const db = createDatabase(database.pool);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
  });

  afterAll(async () => {
    await Promise.all(extraApps.splice(0).map((app) => app.close()));
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('asking for a link', () => {
    it('emails a known customer through the outbox and audits the request', async () => {
      const customer = await newCustomer();
      const response = await askForLink('customer', customer.email).expect(202);
      expect(response.body).toEqual({ status: 'accepted' });

      await relay.run();
      const [message] = await mailpit.waitForMessages(customer.email);
      expect(message?.Subject).toBe('Your Fena Test Task login link');
      const full = await mailpit.message(message!.ID);
      expect(full.HTML).toContain('Ada Buyer');
      expect(full.HTML).toContain('/login/verify#token=');
      expect(full.HTML).toContain('15 minutes');

      const [row] = await query(
        'select status, target_type, target_id from email_outbox where to_email = $1',
        [customer.email],
      );
      expect(row).toMatchObject({ target_type: 'customer', target_id: customer.id });

      const audit = await query(
        `select outcome, actor_type, target_id, metadata from audit_logs
          where action = 'auth.login_link_requested' and target_id = $1`,
        [customer.id],
      );
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ outcome: 'success', actor_type: 'anonymous' });
      // The audit row holds no token, link or email address.
      expect(JSON.stringify(audit)).not.toContain(customer.email);
      expect(JSON.stringify(audit)).not.toContain('token');
    });

    it('answers an unknown email exactly the same, sends nothing and audits the failure', async () => {
      const unknown = `nobody-${randomUUID()}@example.com`;
      const known = await newCustomer();
      const unknownResponse = await askForLink('customer', unknown).expect(202);
      const knownResponse = await askForLink('customer', known.email).expect(202);
      expect(unknownResponse.body).toEqual(knownResponse.body);

      await relay.run();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      expect(await mailpit.messagesTo(unknown)).toHaveLength(0);
      expect(
        await count('select count(*) n from email_outbox where to_email = $1', [unknown]),
      ).toBe(0);
      expect(await count('select count(*) n from login_tokens')).toBeGreaterThan(0);

      const failures = await query(
        `select outcome, target_id, metadata from audit_logs
          where action = 'auth.login_link_requested' and outcome = 'failure'`,
      );
      expect(failures.length).toBeGreaterThan(0);
      expect(failures[0]).toMatchObject({ target_id: null, metadata: { reason: 'no_account' } });
      expect(JSON.stringify(failures)).not.toContain(unknown);
    });

    it('answers known and unknown emails no sooner than the fixed minimum, so timing tells nothing', async () => {
      const known = await newCustomer();
      const durations: number[] = [];
      for (const email of [known.email, `nobody-${randomUUID()}@example.com`]) {
        const startedAt = performance.now();
        await askForLink('customer', email).expect(202);
        durations.push(performance.now() - startedAt);
      }
      for (const duration of durations) {
        expect(duration).toBeGreaterThanOrEqual(MIN_LINK_DURATION_MS - 10);
      }
    });

    it('ignores the case of the email and carries a safe redirect target into the link', async () => {
      const customer = await newCustomer();
      const { link } = await receiveLink('customer', customer.email.toUpperCase(), '/account/info');
      expect(link.pathname).toBe('/login/verify');
      expect(link.searchParams.get('next')).toBe('/account/info');
      expect(link.search).not.toContain('token');
    });

    it('rejects a malformed email and a redirect target outside the site', async () => {
      const bad = await askForLink('customer', 'not-an-email').expect(400);
      expect(problemDetailsSchema.parse(bad.body).code).toBe('VALIDATION_FAILED');
      await askForLink('customer', 'a@example.com', { next: '//evil.test' }).expect(400);
    });
  });

  describe('opening the link', () => {
    it('creates a session cookie with the right attributes and logs the customer in', async () => {
      const customer = await newCustomer('IE');
      const { token } = await receiveLink('customer', customer.email);
      const response = await openSession('customer', token).expect(200);
      expect(response.headers['cache-control']).toBe('no-store');

      expect(response.body).toEqual({
        kind: 'customer',
        id: customer.id,
        name: 'Ada Buyer',
        email: customer.email,
        deliveryCountry: 'IE',
        orderCurrency: 'EUR',
      });
      const setCookie = (response.headers['set-cookie'] as unknown as string[])[0] as string;
      expect(setCookie).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=[A-Za-z0-9_-]{43};`));
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).toContain('Secure'); // NODE_ENV is test here, so not local development
      expect(setCookie).toContain('Path=/');
      expect(setCookie).toContain(`Max-Age=${7 * 24 * 3600}`);

      const me = await http()
        .get('/api/auth/me')
        .set('Cookie', `${SESSION_COOKIE_NAME}=${cookieOf(response)}`)
        .expect(200);
      expect(me.body.user).toMatchObject({
        kind: 'customer',
        id: customer.id,
        deliveryCountry: 'IE',
      });

      const audit = await query(
        `select actor_type, actor_id from audit_logs where action = 'auth.login_succeeded' and target_id = $1`,
        [customer.id],
      );
      expect(audit).toEqual([{ actor_type: 'customer', actor_id: customer.id }]);
    });

    it('stores only hashes: the login token and the session ID never appear in the database', async () => {
      const customer = await newCustomer();
      const { token, cookie } = await logIn('customer', customer.email);
      const sessionId = cookie.slice(SESSION_COOKIE_NAME.length + 1);

      expect(
        await count('select count(*) n from login_tokens where token_hash = $1', [sha256(token)]),
      ).toBe(1);
      expect(
        await count('select count(*) n from login_tokens where token_hash = $1', [token]),
      ).toBe(0);
      expect(
        await count('select count(*) n from sessions where session_hash = $1', [sha256(sessionId)]),
      ).toBe(1);
      expect(
        await count('select count(*) n from sessions where session_hash = $1', [sessionId]),
      ).toBe(0);

      // Nor does the outbox keep the link once the email is sent.
      const outbox = await waitFor(async () => {
        const [row] = await query(
          'select status, variables, body_html, body_text from email_outbox where to_email = $1',
          [customer.email],
        );
        return row?.status === 'sent' ? row : undefined;
      });
      expect(outbox.variables.link).toBe('[removed after sending]');
      expect(JSON.stringify(outbox)).not.toContain(token);
    });

    it('refuses a link used twice, with a clear code, and creates no second session', async () => {
      const customer = await newCustomer();
      const { token } = await receiveLink('customer', customer.email);
      await openSession('customer', token).expect(200);
      const sessionsBefore = await count('select count(*) n from sessions');

      const again = await openSession('customer', token).expect(401);
      expect(problemDetailsSchema.parse(again.body)).toMatchObject({
        code: 'LOGIN_LINK_USED',
        status: 401,
      });
      expect(again.headers['set-cookie']).toBeUndefined();
      expect(await count('select count(*) n from sessions')).toBe(sessionsBefore);

      const failure = await query(
        `select outcome, metadata, target_type, target_id from audit_logs where action = 'auth.login_failed' order by id desc limit 1`,
      );
      expect(failure[0]).toMatchObject({
        outcome: 'failure',
        metadata: { reason: 'LOGIN_LINK_USED' },
        // The failure is filed under the customer the link was made for.
        target_type: 'customer',
        target_id: customer.id,
      });
      expect(JSON.stringify(failure)).not.toContain(token);
    });

    it('files an unknown link under nobody', async () => {
      await openSession('customer', 'x'.repeat(43)).expect(401);
      const failure = await query(
        `select target_type, target_id from audit_logs where action = 'auth.login_failed' order by id desc limit 1`,
      );
      expect(failure[0]).toMatchObject({ target_type: null, target_id: null });
    });

    it('lets exactly one of two simultaneous requests win', async () => {
      const customer = await newCustomer();
      const { token } = await receiveLink('customer', customer.email);
      const results = await Promise.all([
        openSession('customer', token),
        openSession('customer', token),
        openSession('customer', token),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 401, 401]);
    });

    it('refuses a link older than 15 minutes', async () => {
      const customer = await newCustomer();
      const { token } = await receiveLink('customer', customer.email);
      await database.pool.query(
        `update login_tokens set expires_at = now() - interval '1 second' where token_hash = $1`,
        [sha256(token)],
      );
      const response = await openSession('customer', token).expect(401);
      expect(response.body.code).toBe('LOGIN_LINK_EXPIRED');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('gives the token 15 minutes, no more, counted on the database clock', async () => {
      const customer = await newCustomer();
      const { token } = await receiveLink('customer', customer.email);
      // `created_at` is the database `now()`; expiry is exactly 15 minutes after it, with no
      // millisecond of drift that a second clock (the Node process) would add.
      const [row] = await query(
        `select (expires_at = created_at + interval '15 minutes') as exact from login_tokens where token_hash = $1`,
        [sha256(token)],
      );
      expect(row.exact).toBe(true);
    });

    it('refuses an altered or invented token', async () => {
      const customer = await newCustomer();
      const { token } = await receiveLink('customer', customer.email);
      const altered = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
      const response = await openSession('customer', altered).expect(401);
      expect(response.body.code).toBe('LOGIN_LINK_INVALID');
      await openSession('customer', 'x'.repeat(43)).expect(401);
      await http().post('/api/auth/customer/session').send({ token: 'short' }).expect(400);
      // The real token still works: a wrong guess burns nothing.
      await openSession('customer', token).expect(200);
    });
  });

  describe('admin login', () => {
    it('logs the seeded admin in from /admin/login and sends an admin link', async () => {
      const { link } = await receiveLink('admin', adminEmail);
      expect(link.pathname).toBe('/admin/login/verify');
      const { cookie, response } = await logIn('admin', adminEmail);
      expect(response.body).toMatchObject({ kind: 'admin', email: adminEmail });
      expect(response.body.deliveryCountry).toBeUndefined();
      const me = await http().get('/api/auth/me').set('Cookie', cookie).expect(200);
      expect(me.body.user.kind).toBe('admin');
    });

    it('sends nothing when an admin email is asked for at the customer login, and the reverse', async () => {
      const customer = await newCustomer();
      await askForLink('customer', adminEmail).expect(202);
      await askForLink('admin', customer.email).expect(202);
      await relay.run();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      expect(
        await count('select count(*) n from email_outbox where to_email = $1', [customer.email]),
      ).toBe(0);
    });

    it('never opens a session of the other kind with a token', async () => {
      const customer = await newCustomer();
      const customerToken = (await receiveLink('customer', customer.email)).token;
      const adminToken = (await receiveLink('admin', adminEmail)).token;
      const sessionsBefore = await count('select count(*) n from sessions');

      const wrongAdmin = await openSession('admin', customerToken).expect(401);
      expect(wrongAdmin.body.code).toBe('LOGIN_LINK_INVALID');
      const wrongCustomer = await openSession('customer', adminToken).expect(401);
      expect(wrongCustomer.body.code).toBe('LOGIN_LINK_INVALID');
      expect(await count('select count(*) n from sessions')).toBe(sessionsBefore);

      // Refused without being burnt: each token still works where it belongs.
      await openSession('customer', customerToken).expect(200);
      await openSession('admin', adminToken).expect(200);
    });
  });

  describe('sessions', () => {
    it('slides the expiry to 7 days from the last use and refreshes the cookie', async () => {
      const customer = await newCustomer();
      const { cookie } = await logIn('customer', customer.email);
      const sessionId = cookie.slice(SESSION_COOKIE_NAME.length + 1);
      await database.pool.query(
        `update sessions set last_used_at = now() - interval '2 days',
                             expires_at = now() + interval '5 days' where session_hash = $1`,
        [sha256(sessionId)],
      );

      const response = await http()
        .get('/api/probe/customer-only')
        .set('Cookie', cookie)
        .expect(200);
      expect(response.headers['set-cookie']?.[0]).toContain(`${SESSION_COOKIE_NAME}=${sessionId}`);
      const [row] = await query(
        `select extract(epoch from (expires_at - now())) as left_seconds from sessions where session_hash = $1`,
        [sha256(sessionId)],
      );
      expect(Number(row.left_seconds)).toBeGreaterThan(7 * 24 * 3600 - 60);
    });

    it('gives a new session exactly 7 days, counted on the database clock', async () => {
      const customer = await newCustomer();
      const { cookie } = await logIn('customer', customer.email);
      const sessionId = cookie.slice(SESSION_COOKIE_NAME.length + 1);
      const [row] = await query(
        `select (expires_at = created_at + interval '7 days') as exact from sessions where session_hash = $1`,
        [sha256(sessionId)],
      );
      expect(row.exact).toBe(true);
    });

    it('gives an admin session 12 hours, slides it, and never past 24 hours from the login', async () => {
      const { cookie } = await logIn('admin', adminEmail);
      const sessionId = cookie.slice(SESSION_COOKIE_NAME.length + 1);
      const [fresh] = await query(
        `select (expires_at = created_at + interval '12 hours') as exact from sessions where session_hash = $1`,
        [sha256(sessionId)],
      );
      expect(fresh.exact).toBe(true);

      // Used again 20 hours after the login: 12 hours more would pass the 24 hour end.
      await database.pool.query(
        `update sessions set created_at = now() - interval '20 hours',
                             last_used_at = now() - interval '2 minutes',
                             expires_at = now() + interval '1 hour' where session_hash = $1`,
        [sha256(sessionId)],
      );
      const response = await http().get('/api/probe/admin-only').set('Cookie', cookie).expect(200);
      expect(response.headers['set-cookie']?.[0]).toContain('Max-Age=43200');
      const [slid] = await query(
        `select (expires_at = created_at + interval '24 hours') as capped from sessions where session_hash = $1`,
        [sha256(sessionId)],
      );
      expect(slid.capped).toBe(true);

      // The hard end holds even for a session that kept being used.
      await database.pool.query(
        `update sessions set created_at = now() - interval '25 hours',
                             expires_at = now() - interval '1 hour' where session_hash = $1`,
        [sha256(sessionId)],
      );
      await http().get('/api/probe/admin-only').set('Cookie', cookie).expect(401);
    });

    it('does not accept a session whose 7 days are over', async () => {
      const customer = await newCustomer();
      const { cookie } = await logIn('customer', customer.email);
      await database.pool.query(
        `update sessions set expires_at = now() - interval '1 second', last_used_at = now() - interval '7 days'
          where subject_id = $1`,
        [customer.id],
      );
      await http().get('/api/probe/customer-only').set('Cookie', cookie).expect(401);
      const me = await http().get('/api/auth/me').set('Cookie', cookie).expect(200);
      expect(me.body).toEqual({ user: null });
    });

    it('ends the session at once on logout: the same cookie gets 401 afterwards', async () => {
      const customer = await newCustomer();
      const { cookie } = await logIn('customer', customer.email);
      await http().get('/api/probe/customer-only').set('Cookie', cookie).expect(200);

      const response = await http().delete('/api/auth/session').set('Cookie', cookie).expect(204);
      expect(response.headers['set-cookie']?.[0]).toMatch(/fena-test-task-session=;/);
      await http().get('/api/probe/customer-only').set('Cookie', cookie).expect(401);
      const me = await http().get('/api/auth/me').set('Cookie', cookie).expect(200);
      expect(me.body).toEqual({ user: null });

      const audit = await query(
        `select actor_id from audit_logs where action = 'auth.logout' and target_id = $1`,
        [customer.id],
      );
      expect(audit).toHaveLength(1);
      // Logging out twice, or with no cookie, is harmless.
      await http().delete('/api/auth/session').set('Cookie', cookie).expect(204);
      await http().delete('/api/auth/session').expect(204);
    });

    it('reports a visitor as logged out without an error', async () => {
      const response = await http().get('/api/auth/me').expect(200);
      expect(response.body).toEqual({ user: null });
      expect(response.headers['cache-control']).toBe('no-store');
      const junk = await http()
        .get('/api/auth/me')
        .set('Cookie', `${SESSION_COOKIE_NAME}=nonsense`)
        .expect(200);
      expect(junk.body).toEqual({ user: null });
    });
  });

  describe('guards and ownership', () => {
    it('gives 401 without a session on customer and admin endpoints', async () => {
      for (const path of [
        '/api/probe/customer-only',
        '/api/probe/admin-only',
        '/api/probe/orders/o1',
      ]) {
        const response = await http().get(path).expect(401);
        expect(problemDetailsSchema.parse(response.body).code).toBe('UNAUTHORIZED');
        expect(response.headers['content-type']).toContain('application/problem+json');
      }
    });

    it('keeps kinds apart: 403 for a customer on admin endpoints and an admin on customer endpoints', async () => {
      const customer = await newCustomer();
      const customerSession = await logIn('customer', customer.email);
      const adminSession = await logIn('admin', adminEmail);

      const asCustomer = await http()
        .get('/api/probe/admin-only')
        .set('Cookie', customerSession.cookie)
        .expect(403);
      expect(asCustomer.body.code).toBe('FORBIDDEN');
      const asAdmin = await http()
        .get('/api/probe/customer-only')
        .set('Cookie', adminSession.cookie)
        .expect(403);
      expect(asAdmin.body.code).toBe('FORBIDDEN');
      await http().get('/api/probe/orders/o1').set('Cookie', adminSession.cookie).expect(403);

      await http()
        .get('/api/probe/customer-only')
        .set('Cookie', customerSession.cookie)
        .expect(200);
      await http().get('/api/probe/admin-only').set('Cookie', adminSession.cookie).expect(200);
    });

    it("gives 404, not 403, for another customer's resource, and 404 for one that does not exist", async () => {
      const owner = await newCustomer();
      const other = await newCustomer();
      ORDERS['order-1'] = { id: 'order-1', customerId: owner.id };
      const ownerSession = await logIn('customer', owner.email);
      const otherSession = await logIn('customer', other.email);

      const own = await http()
        .get('/api/probe/orders/order-1')
        .set('Cookie', ownerSession.cookie)
        .expect(200);
      expect(own.body.id).toBe('order-1');
      const foreign = await http()
        .get('/api/probe/orders/order-1')
        .set('Cookie', otherSession.cookie)
        .expect(404);
      expect(foreign.body.code).toBe('NOT_FOUND');
      await http().get('/api/probe/orders/missing').set('Cookie', otherSession.cookie).expect(404);
      // Identical answers, so a customer cannot tell the two cases apart.
      const missing = await http()
        .get('/api/probe/orders/missing')
        .set('Cookie', otherSession.cookie);
      expect({ ...foreign.body, requestId: 0, instance: 0 }).toEqual({
        ...missing.body,
        requestId: 0,
        instance: 0,
      });
    });
  });

  describe('rate limits', () => {
    it('allows 5 link requests per email in 15 minutes, then 429 problem details with Retry-After', async () => {
      const email = `limited-${randomUUID()}@example.com`; // unknown: limits count them too
      for (let i = 0; i < 5; i += 1) await askForLink('customer', email).expect(202);
      const response = await askForLink('customer', email).expect(429);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(problemDetailsSchema.parse(response.body)).toMatchObject({
        status: 429,
        code: 'RATE_LIMITED',
      });
      const retryAfter = Number(response.headers['retry-after']);
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(15 * 60);
      // Another address is not affected, and the email limit ignores case.
      await askForLink('customer', `other-${randomUUID()}@example.com`).expect(202);
      await askForLink('customer', email.toUpperCase()).expect(429);
    });

    it('allows 20 link requests per IP in 15 minutes', async () => {
      const ip = freshIp();
      for (let i = 0; i < 20; i += 1) {
        await askForLink('customer', `ip-${randomUUID()}@example.com`, { ip }).expect(202);
      }
      const response = await askForLink('customer', `ip-${randomUUID()}@example.com`, {
        ip,
      }).expect(429);
      expect(response.body.code).toBe('RATE_LIMITED');
      expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
      await askForLink('customer', `ip-${randomUUID()}@example.com`, { ip: freshIp() }).expect(202);
    });

    it('holds across API instances because the counters live in Redis', async () => {
      const second = await createApiTestApp({
        extra: { imports: [AuthModule] },
        // Nest keeps one logger per process, so this instance writes to the same capture.
        customize: (builder) => builder.overrideProvider(LOG_DESTINATION).useValue(destination),
      });
      extraApps.push(second);
      const email = `shared-${randomUUID()}@example.com`;
      const onSecond = (address: string) =>
        request(second.getHttpServer())
          .post('/api/auth/customer/login-link')
          .set('X-Forwarded-For', freshIp())
          .send({ email: address });

      for (let i = 0; i < 3; i += 1) await askForLink('customer', email).expect(202);
      for (let i = 0; i < 2; i += 1) await onSecond(email).expect(202);
      await askForLink('customer', email).expect(429);
      await onSecond(email).expect(429);
    });

    it('limits the admin login separately from the customer login', async () => {
      const email = `admin-limited-${randomUUID()}@example.com`;
      for (let i = 0; i < 5; i += 1) await askForLink('admin', email).expect(202);
      await askForLink('admin', email).expect(429);
      await askForLink('customer', email).expect(202);
    });
  });

  describe('logging links (the false case)', () => {
    it('never logs a link or a token when it is false', () => {
      const everything = JSON.stringify(logLines);
      expect(logLines.length).toBeGreaterThan(0);
      expect(issuedTokens.length).toBeGreaterThan(5);
      for (const token of issuedTokens) expect(everything).not.toContain(token);
      expect(everything).not.toContain('/login/verify');
      expect(everything).not.toContain('Login link for');
    });
  });
});
