import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAST_PAGE_CURSOR, problemDetailsSchema } from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase, createPool } from '../../src/infrastructure/database';
import { seedSettings } from '../../src/modules/settings';

type Query = Record<string, string | number | undefined>;

interface Page {
  items: { id: string | number }[];
  nextCursor: string | null;
  prevCursor: string | null;
}

/** One list under test: where it is, who may read it, and the sorts and filters it takes. */
interface ListCase {
  name: string;
  path: string;
  who: 'admin' | 'customer';
  /** Query variants to walk: each is a sort, direction or filter combination. */
  variants: Query[];
  /** A query that names a different sort or direction than `variants[0]`, to prove a cursor is bound to its sort. */
  otherSort?: Query;
  /** A query with another filter than `variants[0]`, to prove a cursor is bound to its filters. */
  otherFilter: Query;
  /** Another path of the same list (another coupon's redemptions), to prove a cursor is bound to the record the list belongs to. */
  otherPath?: string;
}

const ROWS = 30;
const LIMIT = 4;

describe('cursor paging on every list', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let customerCookie: string;
  let otherCustomerCookie: string;
  let customerId: string;
  let couponId: string;
  let otherCouponId: string;

  const fetchPage = async (
    path: string,
    cookie: string,
    query: Query,
    status = 200,
  ): Promise<Page> => {
    const response = await shop
      .http()
      .get(path)
      .query(Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)))
      .set('Cookie', cookie)
      .set('X-Forwarded-For', shop.freshIp())
      .expect(status);
    return response.body as Page;
  };

  const cookieFor = (who: ListCase['who']) => (who === 'admin' ? adminCookie : customerCookie);

  /** Walks forward with `nextCursor` to the end, then back with `prevCursor` to the start. */
  const walk = async (path: string, cookie: string, query: Query, limit = LIMIT) => {
    const forward: Page[] = [];
    let cursor: string | undefined;
    for (let step = 0; step < 100; step += 1) {
      const page = await fetchPage(path, cookie, { ...query, limit, cursor });
      forward.push(page);
      if (page.nextCursor === null) break;
      cursor = page.nextCursor;
    }
    const backward: Page[] = [];
    let page = forward[forward.length - 1] as Page;
    backward.push(page);
    for (let step = 0; step < 100 && page.prevCursor !== null; step += 1) {
      page = await fetchPage(path, cookie, { ...query, limit, cursor: page.prevCursor });
      backward.push(page);
    }
    return { forward, backward: backward.reverse() };
  };

  const idsOf = (pages: Page[]) => pages.flatMap((page) => page.items.map((item) => item.id));

  /** Every row once, in the order of one big page, at the ends of the walk the cursors are null and in between they are not. */
  const expectExactWalk = async (path: string, cookie: string, query: Query) => {
    const everything = await fetchPage(path, cookie, { ...query, limit: 100 });
    expect(everything.nextCursor).toBeNull();
    expect(everything.prevCursor).toBeNull();
    const expected = everything.items.map((item) => item.id);
    expect(expected.length).toBeGreaterThan(LIMIT * 2);

    const { forward, backward } = await walk(path, cookie, query);
    const walked = idsOf(forward);
    expect(new Set(walked).size).toBe(walked.length);
    expect(walked).toEqual(expected);
    forward.forEach((page, index) => {
      const last = index === forward.length - 1;
      expect(page.prevCursor === null).toBe(index === 0);
      expect(page.nextCursor === null).toBe(last);
      if (!last) expect(page.items).toHaveLength(LIMIT);
    });
    // The way back visits the same pages, in reverse, with the same rows.
    expect(backward.map((page) => page.items.map((item) => item.id))).toEqual(
      forward.map((page) => page.items.map((item) => item.id)),
    );
    expect(backward[0]?.prevCursor).toBeNull();
    await expectWalkFromLast(path, cookie, query, expected);
  };

  /**
   * Last is the final `limit` rows in normal order with no way on; walking back with `prevCursor`
   * from it reaches the real First page (the bare first request, `limit` rows), every page is
   * `limit` rows and no row is skipped. The page before Last may overlap the page after it, and the
   * page that reaches the start does too, since a short page there is widened to the first page.
   */
  const expectWalkFromLast = async (
    path: string,
    cookie: string,
    query: Query,
    expected: (string | number)[],
  ) => {
    const lastPage = await fetchPage(path, cookie, {
      ...query,
      limit: LIMIT,
      cursor: LAST_PAGE_CURSOR,
    });
    expect(lastPage.nextCursor).toBeNull();
    expect(lastPage.prevCursor).not.toBeNull();
    expect(lastPage.items.map((item) => item.id)).toEqual(expected.slice(-LIMIT));

    const pages = [lastPage];
    let page = lastPage;
    for (let step = 0; step < 100 && page.prevCursor !== null; step += 1) {
      page = await fetchPage(path, cookie, { ...query, limit: LIMIT, cursor: page.prevCursor });
      pages.unshift(page);
    }
    const first = await fetchPage(path, cookie, { ...query, limit: LIMIT });
    expect(pages[0]?.items.map((item) => item.id)).toEqual(first.items.map((item) => item.id));
    expect(pages[0]?.items.map((item) => item.id)).toEqual(expected.slice(0, LIMIT));
    expect(pages[0]?.prevCursor).toBeNull();
    expect(pages[0]?.nextCursor).toEqual(first.nextCursor);
    let reached = 0;
    pages.forEach((entry, index) => {
      expect(entry.nextCursor === null).toBe(index === pages.length - 1);
      expect(entry.items).toHaveLength(LIMIT);
      const start = expected.indexOf(entry.items[0]?.id as string | number);
      expect(entry.items.map((item) => item.id)).toEqual(expected.slice(start, start + LIMIT));
      expect(start).toBeLessThanOrEqual(reached);
      reached = start + LIMIT;
    });
    expect(reached).toBe(expected.length);
    // Forward again from First reaches the same Last.
    const everyPage = await fetchPage(path, cookie, {
      ...query,
      limit: 100,
      cursor: LAST_PAGE_CURSOR,
    });
    expect(everyPage.items.map((item) => item.id)).toEqual(expected);
    expect(everyPage.prevCursor).toBeNull();
    expect(everyPage.nextCursor).toBeNull();
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    adminCookie = (await shop.adminSession()).cookie;
    const customer = await shop.newCustomer('GB');
    customerId = customer.id;
    customerCookie = await shop.sessionCookie('customer', customer.id);
    otherCustomerCookie = await shop.sessionCookie('customer', (await shop.newCustomer('GB')).id);

    // Every table gets ROWS rows whose sort values repeat (groups of equal values) and, where a
    // column may be NULL, some NULLs. Timestamps differ only in microseconds on purpose: a cursor
    // that went through a JavaScript Date would repeat or skip rows.
    const micros = (n: string) =>
      `timestamptz '2026-01-01 10:00:00.000100' + ((${n}) % 4) * interval '1 microsecond'`;
    const series = `generate_series(1, ${ROWS}) n`;

    await shop.query(
      `insert into customers (name, email, delivery_country, order_currency, status, suspended_at, suspension_reason, completed_orders_count, abandoned_orders_count, created_at)
       select 'Walk ' || (n % 5), 'walk-' || n || '@cp.test', 'GB', 'GBP',
              case when n % 3 = 0 then 'suspended' else 'active' end,
              case when n % 3 = 0 then now() end, case when n % 3 = 0 then 'walk' end,
              n % 3, n % 2, ${micros('n')} from ${series}`,
    );
    await shop.query(
      `insert into products (name, short_description, in_stock, category, updated_at)
       select 'WalkProd ' || n, 'x', n % 4,
              case n % 3 when 0 then null when 1 then 'furniture' else 'electronics' end, ${micros('n')}
         from ${series}`,
    );
    await shop.query(
      `insert into coupons (code, discount_percentage, expires_at, created_at)
       select 'WALK' || lpad(n::text, 2, '0'), n % 3 + 1,
              case when n % 4 = 0 then null else timestamptz '2030-01-01' + (n % 3) * interval '1 day' end, ${micros('n')}
         from ${series}`,
    );
    const [coupon] = await shop.query(`select id from coupons where code = 'WALK01'`);
    couponId = coupon.id;
    otherCouponId = (await shop.query(`select id from coupons where code = 'WALK02'`))[0].id;
    await shop.query(
      `insert into coupon_redemptions (coupon_id, customer_id, order_id, status, created_at)
       select $1, gen_random_uuid(), gen_random_uuid(), 'consumed', ${micros('n')} from ${series}`,
      [coupon.id],
    );
    await shop.query(
      `insert into payment_attempts (order_id, customer_id, amount_minor, currency, outcome, failure_reason, provider, created_at)
       select gen_random_uuid(), $1, (n % 5) * 100, 'GBP',
              case when n % 2 = 0 then 'failed' else 'succeeded' end,
              case when n % 2 = 0 then 'card_declined' end, 'mock', ${micros('n')}
         from ${series}`,
      [customerId],
    );
    await shop.query(
      `insert into refunds (order_id, customer_id, amount_minor, currency, status, rejection_reason, decided_at, created_at)
       select gen_random_uuid(), $1, 100, 'GBP',
              case when n % 3 = 0 then 'requested' else 'rejected' end,
              case when n % 3 = 0 then null else 'No' end,
              case when n % 3 = 0 then null else now() end, ${micros('n')}
         from ${series}`,
      [customerId],
    );
    await shop.query(
      `insert into email_outbox (type, to_email, status, attempts, last_error, failed_at, created_at)
       select 'test', 'walk@cp.test', 'failed', n % 3, 'boom',
              case when n % 7 = 0 then null else ${micros('n')} end, ${micros('n')}
         from ${series}`,
    );
    await shop.query(
      `insert into audit_logs (occurred_at, category, action, outcome, actor_type)
       select ${micros('n')}, 'system', 'walk.action', 'success', 'system' from ${series}`,
    );
    await shop.query(
      `insert into support_tickets (email, subject, message, status, closed_at, created_at)
       select 'walk-' || n || '@cp.test', 'Walk ticket', 'x',
              case when n % 3 = 0 then 'closed' else 'open' end,
              case when n % 3 = 0 then now() end, ${micros('n')}
         from ${series}`,
    );

    // Orders: place one for real, then clone it, so every column is a valid one.
    const product = await shop.newProduct({ inStock: 100 });
    const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
    const columns: { column_name: string }[] = await shop.query(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'orders' order by ordinal_position`,
    );
    const overrides: Record<string, string> = {
      id: 'gen_random_uuid()',
      access_token_hash: `md5(random()::text) || md5(random()::text)`,
      created_at: micros('n'),
      payment_status: `case when n % 2 = 0 then 'expired' else 'pending' end`,
    };
    await shop.query(
      `insert into orders (${columns.map((c) => c.column_name).join(', ')})
       select ${columns.map((c) => overrides[c.column_name] ?? `o.${c.column_name}`).join(', ')}
         from orders o cross join ${series} where o.id = $1`,
      [placed.order.id],
    );
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  const lists: ListCase[] = [
    {
      name: 'admin orders',
      path: '/api/admin/orders',
      who: 'admin',
      variants: (['createdAt', 'totalMinor', 'status', 'currency'] as const).flatMap((sort) =>
        (['asc', 'desc'] as const).map((dir) => ({ sort, dir })),
      ),
      otherSort: { sort: 'totalMinor', dir: 'asc' },
      otherFilter: { sort: 'createdAt', dir: 'asc', status: 'pending' },
    },
    {
      name: 'admin transactions',
      path: '/api/admin/transactions',
      who: 'admin',
      variants: (['createdAt', 'amountMinor', 'outcome'] as const).flatMap((sort) =>
        (['asc', 'desc'] as const).map((dir) => ({ sort, dir })),
      ),
      otherSort: { sort: 'amountMinor', dir: 'asc' },
      otherFilter: { sort: 'createdAt', dir: 'asc', outcome: 'failed' },
    },
    {
      name: 'admin customers',
      path: '/api/admin/customers',
      who: 'admin',
      variants: (
        ['name', 'email', 'createdAt', 'completedOrdersCount', 'abandonedOrdersCount'] as const
      )
        .flatMap((sort) =>
          (['asc', 'desc'] as const).map((dir) => ({ sort, dir, search: 'cp.test' })),
        )
        .concat(
          (['asc', 'desc'] as const).flatMap((dir) =>
            (['active', 'suspended'] as const).map((status) => ({
              sort: 'createdAt' as const,
              dir,
              search: 'cp.test',
              status,
            })),
          ),
        ),
      otherSort: { sort: 'email', dir: 'asc', search: 'cp.test' },
      otherFilter: { sort: 'name', dir: 'asc', search: 'walk-1' },
    },
    {
      name: 'admin products',
      path: '/api/admin/products',
      who: 'admin',
      variants: (['name', 'inStock', 'category', 'updatedAt'] as const).flatMap((sort) =>
        (['asc', 'desc'] as const).map((dir) => ({ sort, dir, search: 'WalkProd' })),
      ),
      otherSort: { sort: 'inStock', dir: 'asc', search: 'WalkProd' },
      otherFilter: { sort: 'name', dir: 'asc', search: 'WalkProd 1' },
    },
    {
      name: 'admin coupons',
      path: '/api/admin/coupons',
      who: 'admin',
      variants: (['code', 'createdAt', 'discountPercentage', 'expiresAt'] as const).flatMap(
        (sort) => (['asc', 'desc'] as const).map((dir) => ({ sort, dir, search: 'WALK' })),
      ),
      otherSort: { sort: 'code', dir: 'desc', search: 'WALK' },
      otherFilter: { sort: 'code', dir: 'asc', search: 'WALK', status: 'active' },
    },
    {
      name: 'admin audit log',
      path: '/api/admin/audit',
      who: 'admin',
      variants: (['asc', 'desc'] as const).map((dir) => ({ dir, action: 'walk.action' })),
      otherSort: { dir: 'desc', action: 'walk.action' },
      otherFilter: { dir: 'desc', action: 'walk.action', outcome: 'success' },
    },
    {
      name: 'admin failed emails',
      path: '/api/admin/emails',
      who: 'admin',
      variants: (['failedAt', 'createdAt', 'attempts'] as const).flatMap((sort) =>
        (['asc', 'desc'] as const).map((dir) => ({ sort, dir })),
      ),
      otherSort: { sort: 'attempts', dir: 'asc' },
      otherFilter: { sort: 'failedAt', dir: 'asc', type: 'test' },
    },
    {
      name: 'admin coupon redemptions',
      get path() {
        return `/api/admin/coupons/${couponId}/redemptions`;
      },
      get otherPath() {
        return `/api/admin/coupons/${otherCouponId}/redemptions`;
      },
      who: 'admin',
      variants: [{}],
      otherFilter: {},
    },
    {
      name: 'admin refunds queue',
      path: '/api/admin/refunds',
      who: 'admin',
      variants: [{}, { status: 'open' }, { status: 'rejected' }],
      otherFilter: { status: 'requested' },
    },
    {
      name: 'admin tickets',
      path: '/api/admin/tickets',
      who: 'admin',
      variants: [{ status: 'all' }, {}, { status: 'closed' }],
      otherFilter: { status: 'closed' },
    },
    {
      name: 'my orders',
      path: '/api/orders',
      who: 'customer',
      variants: [{}],
      otherFilter: {},
    },
    {
      name: 'my payments',
      path: '/api/payments',
      who: 'customer',
      variants: [{}],
      otherFilter: {},
    },
    {
      name: 'my refunds',
      path: '/api/refunds',
      who: 'customer',
      variants: [{}],
      otherFilter: {},
    },
  ];

  describe.each(lists)('$name', (list) => {
    it('walks forward with nextCursor and back with prevCursor: every row once, in order, ties included', async () => {
      for (const variant of list.variants) {
        await expectExactWalk(list.path, cookieFor(list.who), variant);
      }
    });

    it('refuses a malformed, damaged or foreign cursor with 400 INVALID_CURSOR', async () => {
      const cookie = cookieFor(list.who);
      const base = list.variants[0] as Query;
      const first = await fetchPage(list.path, cookie, { ...base, limit: 2 });
      const cursor = first.nextCursor as string;
      expect(cursor).toBeTruthy();
      const refused = async (query: Query, useCookie = cookie) => {
        const response = await shop
          .http()
          .get(list.path)
          .query(Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)))
          .set('Cookie', useCookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(400);
        expect(problemDetailsSchema.parse(response.body).code).toBe('INVALID_CURSOR');
      };
      const flipped = `${cursor[0] === 'e' ? 'f' : 'e'}${cursor.slice(1)}`;
      for (const bad of ['garbage', 'a.b', '.', `${cursor}.x`, cursor.slice(0, -3), flipped]) {
        await refused({ ...base, limit: 2, cursor: bad });
      }
      // The same cursor works as issued, and answers the same page again.
      expect(await fetchPage(list.path, cookie, { ...base, limit: 2, cursor })).toEqual(
        await fetchPage(list.path, cookie, { ...base, limit: 2, cursor }),
      );
      if (list.otherSort) await refused({ ...list.otherSort, limit: 2, cursor });
      if (Object.keys(list.otherFilter).length > 0) {
        await refused({ ...list.otherFilter, limit: 2, cursor });
      }
      if (list.who === 'customer') await refused({ limit: 2, cursor }, otherCustomerCookie);
      if (list.otherPath) {
        const response = await shop
          .http()
          .get(list.otherPath)
          .query({ ...base, limit: 2, cursor })
          .set('Cookie', cookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(400);
        expect(problemDetailsSchema.parse(response.body).code).toBe('INVALID_CURSOR');
      }
    });

    it('reads Last in the sort, direction and filter of its own request, never the first page', async () => {
      const cookie = cookieFor(list.who);
      const base = list.variants[0] as Query;
      const other = list.otherSort ?? list.variants[1];
      const ids = async (query: Query) =>
        (await fetchPage(list.path, cookie, { ...query, limit: 100 })).items.map((i) => i.id);
      for (const query of other ? [base, other] : [base]) {
        const last = await fetchPage(list.path, cookie, {
          ...query,
          limit: 2,
          cursor: LAST_PAGE_CURSOR,
        });
        expect(last.items.map((item) => item.id)).toEqual((await ids(query)).slice(-2));
      }
    });

    it('takes a limit of 1 to 100 (20 by default) and refuses the rest with 400', async () => {
      const cookie = cookieFor(list.who);
      const base = list.variants[0] as Query;
      expect((await fetchPage(list.path, cookie, { ...base, limit: 1 })).items).toHaveLength(1);
      expect((await fetchPage(list.path, cookie, { ...base, limit: 100 })).items.length).toBe(
        ROWS + (list.name === 'my orders' ? 1 : 0) + (list.name === 'admin orders' ? 1 : 0),
      );
      expect((await fetchPage(list.path, cookie, base)).items).toHaveLength(20);
      for (const limit of ['0', '101', '-1', 'abc', '1.5']) {
        const response = await shop
          .http()
          .get(list.path)
          .query({ ...base, limit })
          .set('Cookie', cookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(400);
        expect(problemDetailsSchema.parse(response.body).code).toBe('VALIDATION_FAILED');
      }
    });

    it('sends no page numbers and no totals', async () => {
      const page = await fetchPage(list.path, cookieFor(list.who), {
        ...(list.variants[0] as Query),
        limit: 2,
      });
      expect(Object.keys(page).sort()).toEqual(['items', 'nextCursor', 'prevCursor']);
    });
  });

  it('refuses a damaged copy of the reserved last cursor', async () => {
    for (const bad of ['LAST', 'last.', ' last', 'last.x']) {
      const response = await shop
        .http()
        .get('/api/admin/orders')
        .query({ limit: 2, cursor: bad })
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(400);
      expect(problemDetailsSchema.parse(response.body).code).toBe('INVALID_CURSOR');
    }
  });

  it('refuses a cursor of one list on another', async () => {
    const first = await fetchPage('/api/admin/orders', adminCookie, { limit: 2 });
    await shop
      .http()
      .get('/api/admin/transactions')
      .query({ limit: 2, cursor: first.nextCursor ?? '' })
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', shop.freshIp())
      .expect(400);
  });

  it('reads timestamps in the ISO format whatever DateStyle the database is set to', async () => {
    const name = new URL(environment.databaseUrl).pathname.slice(1);
    await shop.query(`alter database ${name} set datestyle = 'SQL, DMY'`);
    const pool = createPool(environment.databaseUrl, 1);
    try {
      const [row] = (await pool.query('show datestyle')).rows;
      expect(row.DateStyle).toBe('ISO, MDY');
    } finally {
      await pool.end();
      await shop.query(`alter database ${name} reset datestyle`);
    }
  });

  describe('rows inserted in the middle of a walk', () => {
    it('never repeat or skip a row: rows ahead of the cursor show up, rows behind it show up on the way back', async () => {
      const path = '/api/admin/customers';
      const query = { sort: 'name', dir: 'asc', search: 'cp.test' };
      const everything = await fetchPage(path, adminCookie, { ...query, limit: 100 });
      const original = everything.items.map((item) => item.id);

      const first = await fetchPage(path, adminCookie, { ...query, limit: LIMIT });
      const second = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: first.nextCursor ?? '',
      });
      const boundary = second.items[second.items.length - 1] as { id: string; name?: string };
      const [boundaryRow] = await shop.query('select name from customers where id = $1', [
        boundary.id,
      ]);

      const insert = async (name: string, id?: string) =>
        (
          await shop.query(
            `insert into customers (id, name, email, delivery_country, order_currency)
             values (coalesce($3::uuid, gen_random_uuid()), $1, $2, 'GB', 'GBP') returning id`,
            [name, `${randomUUID()}@cp.test`, id ?? null],
          )
        )[0].id as string;
      const ahead = await insert('ZZ ahead of the cursor');
      const behind = await insert('AA behind the cursor');
      // Rows that tie with the last row of page 2 on the sort value: the ID decides which side they are on.
      const tiedAfter = await insert(boundaryRow.name, 'ffffffff-ffff-4fff-8fff-ffffffffffff');
      const tiedBefore = await insert(boundaryRow.name, '00000000-0000-4000-8000-000000000000');

      const rest: Page[] = [];
      let cursor = second.nextCursor;
      while (cursor) {
        const page = await fetchPage(path, adminCookie, { ...query, limit: LIMIT, cursor });
        rest.push(page);
        cursor = page.nextCursor;
      }
      const forward = [first, second, ...rest];
      const walked = idsOf(forward) as string[];
      expect(new Set(walked).size).toBe(walked.length);
      for (const id of original) expect(walked).toContain(id);
      expect(walked).toContain(ahead);
      expect(walked).toContain(tiedAfter);
      expect(walked).not.toContain(behind);
      expect(walked).not.toContain(tiedBefore);

      // Back to the start: the rows that were behind are there now, each once.
      let page = forward[forward.length - 1] as Page;
      const back: Page[] = [page];
      while (page.prevCursor) {
        page = await fetchPage(path, adminCookie, {
          ...query,
          limit: LIMIT,
          cursor: page.prevCursor,
        });
        back.unshift(page);
      }
      // The page that reaches the start is the real first page, so it may repeat rows of the next.
      const walkedBack = new Set(idsOf(back) as string[]);
      for (const id of [...original, ahead, behind, tiedAfter, tiedBefore]) {
        expect(walkedBack).toContain(id);
      }
      expect(walkedBack.size).toBe(original.length + 4);
    });

    it('keep an audit walk exact while newer rows arrive at its head', async () => {
      const path = '/api/admin/audit';
      const query = { dir: 'desc', action: 'walk.action' };
      const first = await fetchPage(path, adminCookie, { ...query, limit: LIMIT });
      const originalSecond = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: first.nextCursor ?? '',
      });
      const added = (
        await shop.query(
          `insert into audit_logs (occurred_at, category, action, outcome, actor_type)
           select now() + n * interval '1 second', 'system', 'walk.action', 'success', 'system'
             from generate_series(1, 3) n returning id`,
        )
      ).map((row) => Number(row.id));

      // The next page after the first one is still the one that followed it before the new rows.
      const second = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: first.nextCursor ?? '',
      });
      expect(second.items.map((item) => item.id)).toEqual(
        originalSecond.items.map((item) => item.id),
      );
      // Going back to the first page now shows the new rows first, and nothing twice.
      const back = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: second.prevCursor ?? '',
      });
      expect(back.items.map((item) => item.id)).toEqual(first.items.map((item) => item.id));
      const fresh = await fetchPage(path, adminCookie, { ...query, limit: 100 });
      const ids = fresh.items.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.slice(0, 3)).toEqual([...added].reverse());
    });
  });

  describe('a page that emptied under the reader', () => {
    it('still leads back: the previous cursor of an empty page includes the row it came from', async () => {
      const path = '/api/admin/emails';
      const query = { sort: 'attempts', dir: 'asc' };
      const everything = await fetchPage(path, adminCookie, { ...query, limit: 100 });
      // Read everything but the last row, then make that last row disappear before asking for it.
      const head = await fetchPage(path, adminCookie, {
        ...query,
        limit: everything.items.length - 1,
      });
      expect(head.nextCursor).not.toBeNull();
      const lastId = everything.items[everything.items.length - 1]?.id;
      await shop.query('update email_outbox set status = $2 where id = $1', [lastId, 'sent']);
      const empty = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: head.nextCursor ?? '',
      });
      expect(empty.items).toEqual([]);
      expect(empty.nextCursor).toBeNull();
      expect(empty.prevCursor).not.toBeNull();
      const back = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: empty.prevCursor ?? '',
      });
      expect(back.items.length).toBeGreaterThan(0);
      expect(back.items.map((item) => item.id)).toContain(head.items[head.items.length - 1]?.id);
      await shop.query('update email_outbox set status = $2 where id = $1', [lastId, 'failed']);
    });

    it('leaves a way forward when the rows before the reader are gone: an empty previous page has a next cursor that returns to the rows', async () => {
      const path = '/api/admin/emails';
      const query = { sort: 'attempts', dir: 'asc' };
      const first = await fetchPage(path, adminCookie, { ...query, limit: LIMIT });
      const second = await fetchPage(path, adminCookie, {
        ...query,
        limit: LIMIT,
        cursor: first.nextCursor ?? '',
      });
      expect(second.prevCursor).not.toBeNull();
      const gone = first.items.map((item) => item.id);
      await shop.query(`update email_outbox set status = 'sent' where id = any($1::uuid[])`, [
        gone,
      ]);
      try {
        const empty = await fetchPage(path, adminCookie, {
          ...query,
          limit: LIMIT,
          cursor: second.prevCursor ?? '',
        });
        expect(empty.items).toEqual([]);
        expect(empty.prevCursor).toBeNull();
        expect(empty.nextCursor).not.toBeNull();
        const forward = await fetchPage(path, adminCookie, {
          ...query,
          limit: LIMIT,
          cursor: empty.nextCursor ?? '',
        });
        expect(forward.items.map((item) => item.id)).toEqual(second.items.map((item) => item.id));
      } finally {
        await shop.query(`update email_outbox set status = 'failed' where id = any($1::uuid[])`, [
          gone,
        ]);
      }
    });
  });
});
