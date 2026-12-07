import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAST_PAGE_CURSOR } from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import {
  keysetPage,
  type KeysetColumn,
  type KeysetRequest,
} from '../../src/infrastructure/database';

const dialect = new PgDialect();
const ROWS = 40_000;
const LIMIT = 20;
// Fixed IDs the link filters look for: one row in 400 carries each, so the filter's index is the cheaper plan.
const FILTER_CUSTOMER = '00000000-0000-4000-8000-0000000000a1';
const FILTER_COUPON = '00000000-0000-4000-8000-0000000000c1';
const FILTER_PRODUCT = '00000000-0000-4000-8000-0000000000b1';
const FILTER_ORDER = '00000000-0000-4000-8000-0000000000d1';

interface PlanNode {
  'Node Type': string;
  'Relation Name'?: string;
  'Index Name'?: string;
  'Index Cond'?: string;
  Plans?: PlanNode[];
}

/** Every node of a plan tree, parents first. */
function nodesOf(node: PlanNode): PlanNode[] {
  return [node, ...(node.Plans ?? []).flatMap(nodesOf)];
}

describe('the indexes behind cursor paging (EXPLAIN)', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const customer = await shop.newCustomer('GB');
    const product = await shop.newProduct({ inStock: 100 });
    const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
    const columns: { column_name: string }[] = await shop.query(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'orders' order by ordinal_position`,
    );
    const overrides: Record<string, string> = {
      id: 'gen_random_uuid()',
      access_token_hash: `md5(random()::text) || md5(random()::text)`,
      created_at: `now() - n * interval '1 second'`,
      // A few completed orders, like the other filter targets: the partial index is then the cheaper plan.
      payment_status: `case when n % 5 = 0 then 'expired' when n % 400 = 1 then 'paid' when n % 400 = 2 then 'refunded' else 'pending' end`,
      paid_at: `case when n % 400 in (1, 2) then now() end`,
      customer_id: `case when n % 400 = 0 then '${FILTER_CUSTOMER}'::uuid else gen_random_uuid() end`,
      coupon_id: `case when n % 400 = 1 then '${FILTER_COUPON}'::uuid end`,
    };
    await shop.query(
      `insert into orders (${columns.map((c) => c.column_name).join(', ')})
       select ${columns.map((c) => overrides[c.column_name] ?? `o.${c.column_name}`).join(', ')}
         from orders o cross join generate_series(1, ${ROWS}) n where o.id = $1`,
      [placed.order.id],
    );
    await shop.query(
      `insert into order_lines (order_id, position, product_id, product_name, unit_price_minor, quantity,
                                subtotal_minor, discount_minor, net_minor, vat_minor, total_minor)
       select id, 0, case when row_number() over () % 400 = 2 then '${FILTER_PRODUCT}'::uuid else gen_random_uuid() end,
              'Plan product', 0, 1, 0, 0, 0, 0, 0
         from orders where id <> $1`,
      [placed.order.id],
    );
    await shop.query(
      `insert into payment_attempts (order_id, customer_id, amount_minor, currency, outcome, failure_reason, provider, created_at)
       select case when n % 400 = 0 then '${FILTER_ORDER}'::uuid else gen_random_uuid() end,
              case when n % 400 = 1 then '${FILTER_CUSTOMER}'::uuid else gen_random_uuid() end,
              100, 'GBP', 'failed', 'card_declined', 'mock', now() - n * interval '1 second'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query(
      `insert into refunds (order_id, customer_id, amount_minor, currency, status, rejection_reason, decided_at, created_at)
       select case when n % 400 = 0 then '${FILTER_ORDER}'::uuid else gen_random_uuid() end,
              case when n % 400 = 1 then '${FILTER_CUSTOMER}'::uuid else gen_random_uuid() end,
              100, 'GBP', case when n % 400 = 0 then 'rejected' else 'requested' end,
              case when n % 400 = 0 then 'No' end, case when n % 400 = 0 then now() end,
              now() - n * interval '1 second'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query(
      `insert into audit_logs (occurred_at, category, action, outcome, actor_type)
       select now() - n * interval '1 second', case when n % 4 = 0 then 'order' else 'system' end,
              'plan.action', 'success', 'system'
         from generate_series(1, ${ROWS}) n`,
    );
    // Nullable sorts: one row in twenty failed emails has no `failed_at`, and a third of the products have no category.
    await shop.query(
      `insert into email_outbox (type, to_email, status, attempts, last_error, failed_at, created_at)
       select 'plan', 'plan@cp.test', case when n % 10 = 0 then 'sent' else 'failed' end, n % 3, 'boom',
              case when n % 20 = 0 then null else now() - n * interval '1 second' end,
              now() - n * interval '1 second'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query(
      `insert into products (name, short_description, in_stock, category, updated_at)
       select 'PlanProd ' || n, 'x', n % 50,
              case n % 3 when 0 then null when 1 then 'furniture' else 'electronics' end,
              now() - n * interval '1 second'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query(
      `insert into customers (name, email, delivery_country, order_currency, status, suspended_at, suspension_reason, created_at)
       select 'PlanCustomer ' || n, 'plan-' || n || '@cp.test', 'GB', 'GBP',
              case when n % 5 = 0 then 'suspended' else 'active' end,
              case when n % 5 = 0 then now() end, case when n % 5 = 0 then 'plan' end,
              now() - n * interval '1 second'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query(
      `insert into support_tickets (email, subject, message, status, closed_at, created_at)
       select 'plan-' || n || '@cp.test', 'Plan ticket', 'x',
              case when n % 5 = 0 then 'open' else 'closed' end,
              case when n % 5 <> 0 then now() end, now() - n * interval '1 second'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query('analyze support_tickets');
    await shop.query('analyze customers');
    await shop.query('analyze orders');
    await shop.query('analyze order_lines');
    await shop.query('analyze payment_attempts');
    await shop.query('analyze refunds');
    await shop.query('analyze audit_logs');
    await shop.query('analyze email_outbox');
    await shop.query('analyze products');
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  /**
   * Walks a list with `keysetPage` and explains the exact statement of the first page, of a page
   * deep into the list (30 pages in), of the way back from it and of the last page. The statement is put together
   * from what `keysetPage` hands over (key columns, condition, order, limit), the same pieces the
   * repositories use, with the table's own column names.
   */
  const explainWalk = async (options: {
    request: Omit<KeysetRequest, 'cursor' | 'limit'>;
    sort: KeysetColumn;
    id: KeysetColumn;
    table: string;
    filter: SQL | undefined;
  }) => {
    const plans: Record<'first' | 'later' | 'back' | 'last', string[]> = {
      first: [],
      later: [],
      back: [],
      last: [],
    };
    const run = (cursor: string | undefined, into: keyof typeof plans) => {
      // A page of a nullable sort can take two statements (the values, then the NULLs): the plan is every node of all of them.
      plans[into] = [];
      return keysetPage({
        request: { ...options.request, cursor, limit: LIMIT },
        sort: options.sort,
        id: options.id,
        fetch: async (query) => {
          const where = options.filter
            ? sql`${options.filter} and ${query.keyset ?? sql`true`}`
            : (query.keyset ?? sql`true`);
          const statement = sql`select ${query.keys.cursorSortKey} as "cursorSortKey", ${query.keys.cursorIdKey} as "cursorIdKey" from ${sql.identifier(options.table)} where ${where} order by ${sql.join(query.orderBy, sql`, `)} limit ${query.limit}`;
          const { sql: text, params } = dialect.sqlToQuery(statement);
          const explained = await shop.database.pool.query(`explain (format json) ${text}`, params);
          plans[into].push(
            ...nodesOf(explained.rows[0]['QUERY PLAN'][0].Plan as PlanNode).map(
              (node) =>
                `${node['Node Type']}${node['Index Name'] ? ` ${node['Index Name']}` : ''}${node['Index Cond'] ? ' [Index Cond]' : ''}`,
            ),
          );
          return (await shop.database.pool.query(text, params)).rows;
        },
      });
    };
    const first = await run(undefined, 'first');
    let later = first;
    for (let step = 0; step < 30 && later.nextCursor; step += 1) {
      later = await run(later.nextCursor, 'later');
    }
    expect(later.prevCursor).not.toBeNull();
    await run(later.prevCursor ?? undefined, 'back');
    const last = await run(LAST_PAGE_CURSOR, 'last');
    expect(last.nextCursor).toBeNull();
    expect(last.prevCursor).not.toBeNull();
    return plans;
  };

  const expectIndexed = (plans: Record<string, string[]>, what: string) => {
    for (const [page, nodes] of Object.entries(plans)) {
      const label = `${what}, ${page} page: ${nodes.join(' > ')}`;
      expect(
        nodes.some((node) => node.startsWith('Index')),
        label,
      ).toBe(true);
      expect(
        nodes.some((node) => node.startsWith('Seq Scan') || node.startsWith('Sort')),
        label,
      ).toBe(false);
    }
  };

  /** A page that follows a cursor must be found by the index (an `Index Cond`), not by reading the index from its start and filtering. */
  const expectIndexCond = (plans: Record<string, string[]>, what: string) => {
    for (const page of ['later', 'back'] as const) {
      const scans = (plans[page] ?? []).filter((node) => node.startsWith('Index'));
      expect(scans.length, `${what}, ${page} page`).toBeGreaterThan(0);
      for (const scan of scans) {
        expect(scan, `${what}, ${page} page: ${(plans[page] ?? []).join(' > ')}`).toContain(
          '[Index Cond]',
        );
      }
    }
  };

  /** The last page of a filtered list finds its rows by the filter's index condition; an unfiltered one is a backward walk of the index with a limit, there is no condition to show. */
  const expectLastPageCond = (plans: Record<string, string[]>, what: string) => {
    const scans = (plans.last ?? []).filter((node) => node.startsWith('Index'));
    expect(scans.length, `${what}, last page`).toBeGreaterThan(0);
    for (const scan of scans) {
      expect(scan, `${what}, last page: ${(plans.last ?? []).join(' > ')}`).toContain(
        '[Index Cond]',
      );
    }
  };

  /** A few matching rows may be read by a bitmap scan and sorted, which is fine: what matters is that the filter's own index finds them and nothing reads a table in full. */
  const expectFilterIndex = (plans: Record<string, string[]>, what: string, indexName: string) => {
    for (const [page, nodes] of Object.entries(plans)) {
      const label = `${what}, ${page} page: ${nodes.join(' > ')}`;
      expect(
        nodes.some((node) => node.includes(` ${indexName} `) && node.includes('[Index Cond]')),
        `${label} (expected ${indexName})`,
      ).toBe(true);
      expect(
        nodes.some((node) => node.startsWith('Seq Scan')),
        label,
      ).toBe(false);
    }
  };

  it('uses an index for the first page and a later page of the admin orders list, in both directions and with a status filter', async () => {
    for (const dir of ['desc', 'asc'] as const) {
      for (const status of [undefined, 'expired'] as const) {
        const plans = await explainWalk({
          request: { scope: 'plans.orders', sort: 'createdAt', dir, filters: { status } },
          sort: { expression: sql`created_at`, type: 'timestamptz' },
          id: { expression: sql`id`, type: 'uuid' },
          table: 'orders',
          filter: status ? sql`payment_status = ${status}` : undefined,
        });
        expectIndexed(plans, `orders ${dir} ${status ?? 'all'}`);
        if (status) expectLastPageCond(plans, `orders ${dir} ${status}`);
      }
    }
  });

  it('serves the completed status (paid or refunded) of the orders list by its own partial index on every page, in both directions', async () => {
    for (const dir of ['desc', 'asc'] as const) {
      const plans = await explainWalk({
        request: {
          scope: 'plans.orders.completed',
          sort: 'createdAt',
          dir,
          filters: { status: 'completed' },
        },
        sort: { expression: sql`created_at`, type: 'timestamptz' },
        id: { expression: sql`id`, type: 'uuid' },
        table: 'orders',
        filter: sql`payment_status in ('paid', 'refunded')`,
      });
      for (const [page, nodes] of Object.entries(plans)) {
        const label = `completed orders ${dir}, ${page} page: ${nodes.join(' > ')}`;
        expect(
          nodes.some((node) => node.includes(' orders_completed_created_idx')),
          label,
        ).toBe(true);
        expect(
          nodes.some((node) => node.startsWith('Seq Scan') || node.startsWith('Sort')),
          label,
        ).toBe(false);
      }
      expectIndexCond(plans, `completed orders ${dir}`);
    }
  });

  it('uses an index for the first page and a later page of the admin customers list, in both directions and with a status filter', async () => {
    for (const dir of ['desc', 'asc'] as const) {
      for (const status of [undefined, 'suspended'] as const) {
        const plans = await explainWalk({
          request: { scope: 'plans.customers', sort: 'createdAt', dir, filters: { status } },
          sort: { expression: sql`created_at`, type: 'timestamptz' },
          id: { expression: sql`id`, type: 'uuid' },
          table: 'customers',
          filter: status ? sql`status = ${status}` : undefined,
        });
        expectIndexed(plans, `customers ${dir} ${status ?? 'all'}`);
        if (status) {
          expectIndexCond(plans, `customers ${dir} ${status}`);
          expectLastPageCond(plans, `customers ${dir} ${status}`);
        }
      }
    }
  });

  it('uses an index for the first page and a later page of the admin tickets list, for the open tickets and for all', async () => {
    for (const status of ['all', 'open'] as const) {
      const plans = await explainWalk({
        request: { scope: 'plans.tickets', sort: 'createdAt', dir: 'desc', filters: { status } },
        sort: { expression: sql`created_at`, type: 'timestamptz' },
        id: { expression: sql`id`, type: 'uuid' },
        table: 'support_tickets',
        filter: status === 'all' ? undefined : sql`status = ${status}`,
      });
      expectIndexed(plans, `tickets ${status}`);
      if (status !== 'all') expectLastPageCond(plans, `tickets ${status}`);
    }
  });

  it('uses an index for the first page and a later page of the audit log, in both directions and with a category filter', async () => {
    for (const dir of ['desc', 'asc'] as const) {
      for (const category of [undefined, 'order'] as const) {
        const plans = await explainWalk({
          request: { scope: 'plans.audit', sort: 'occurredAt', dir, filters: { category } },
          sort: { expression: sql`occurred_at`, type: 'timestamptz' },
          id: { expression: sql`id`, type: 'bigint' },
          table: 'audit_logs',
          filter: category ? sql`category = ${category}` : undefined,
        });
        expectIndexed(plans, `audit ${dir} ${category ?? 'all'}`);
        if (category) expectLastPageCond(plans, `audit ${dir} ${category}`);
      }
    }
  });

  it('finds a deep page of a nullable sort by an Index Cond, in both directions: failed emails by failed_at and products by category', async () => {
    for (const dir of ['asc', 'desc'] as const) {
      const emails = await explainWalk({
        request: { scope: 'plans.emails', sort: 'failedAt', dir, filters: {} },
        sort: { expression: sql`failed_at`, type: 'timestamptz', nullable: true },
        id: { expression: sql`id`, type: 'uuid' },
        table: 'email_outbox',
        filter: sql`status = 'failed'`,
      });
      expectIndexed(emails, `failed emails ${dir}`);
      expectIndexCond(emails, `failed emails ${dir}`);

      const productList = await explainWalk({
        request: { scope: 'plans.products', sort: 'category', dir, filters: {} },
        sort: { expression: sql`category`, type: 'text', nullable: true },
        id: { expression: sql`id`, type: 'uuid' },
        table: 'products',
        filter: undefined,
      });
      expectIndexed(productList, `products ${dir}`);
      expectIndexCond(productList, `products ${dir}`);
    }
  });

  it('finds the rows of an ID filter through its index on every page, never by a full table scan', async () => {
    const created = { expression: sql`created_at`, type: 'timestamptz' } as const;
    const id = { expression: sql`id`, type: 'uuid' } as const;
    for (const dir of ['desc', 'asc'] as const) {
      const cases = [
        ['orders', 'customerId', FILTER_CUSTOMER, 'customer_id', 'orders_customer_created_idx'],
        ['orders', 'couponId', FILTER_COUPON, 'coupon_id', 'orders_coupon_created_idx'],
        [
          'payment_attempts',
          'customerId',
          FILTER_CUSTOMER,
          'customer_id',
          'payment_attempts_customer_idx',
        ],
        ['payment_attempts', 'orderId', FILTER_ORDER, 'order_id', 'payment_attempts_order_idx'],
        ['refunds', 'customerId', FILTER_CUSTOMER, 'customer_id', 'refunds_customer_created_idx'],
        ['refunds', 'orderId', FILTER_ORDER, 'order_id', 'refunds_order_created_idx'],
      ] as const;
      for (const [table, name, value, column, indexName] of cases) {
        const plans = await explainWalk({
          request: {
            scope: `plans.${table}.${name}`,
            sort: 'createdAt',
            dir,
            filters: { [name]: value },
          },
          sort: created,
          id,
          table,
          filter: sql`${sql.identifier(column)} = ${value}`,
        });
        expectFilterIndex(plans, `${table} by ${name} ${dir}`, indexName);
      }
    }
  });

  it("searches one customer's orders by number or product name on the customer's own index, never by a full table scan", async () => {
    for (const search of ['Plan prod', 'an PRODUCT']) {
      const plans = await explainWalk({
        request: {
          scope: 'plans.orders.mine.search',
          sort: 'createdAt',
          dir: 'desc',
          filters: { customerId: FILTER_CUSTOMER, search },
        },
        sort: { expression: sql`created_at`, type: 'timestamptz' },
        id: { expression: sql`id`, type: 'uuid' },
        table: 'orders',
        filter: sql`customer_id = ${FILTER_CUSTOMER} and (id::text ilike ${`${search}%`} or exists (select 1 from order_lines where order_lines.order_id = orders.id and order_lines.product_name ilike ${`%${search}%`}))`,
      });
      expectFilterIndex(plans, `my orders, search ${search}`, 'orders_customer_created_idx');
      for (const [page, nodes] of Object.entries(plans)) {
        expect(
          nodes.some((node) => node.startsWith('Seq Scan')),
          `my orders, search ${search}, ${page} page: ${nodes.join(' > ')}`,
        ).toBe(false);
      }
    }
  });

  it('reads the lines of a product through their index and never scans the orders table in full', async () => {
    for (const dir of ['desc', 'asc'] as const) {
      const plans = await explainWalk({
        request: {
          scope: 'plans.orders.product',
          sort: 'createdAt',
          dir,
          filters: { productId: FILTER_PRODUCT },
        },
        sort: { expression: sql`created_at`, type: 'timestamptz' },
        id: { expression: sql`id`, type: 'uuid' },
        table: 'orders',
        filter: sql`id in (select order_id from order_lines where product_id = ${FILTER_PRODUCT})`,
      });
      expectFilterIndex(plans, `orders by product ${dir}`, 'order_lines_product_order_idx');
    }
  });
});
