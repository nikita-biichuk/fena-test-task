import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

interface PlanNode {
  'Node Type': string;
  'Relation Name'?: string;
  'Index Name'?: string;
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
      payment_status: `case when n % 5 = 0 then 'expired' else 'pending' end`,
    };
    await shop.query(
      `insert into orders (${columns.map((c) => c.column_name).join(', ')})
       select ${columns.map((c) => overrides[c.column_name] ?? `o.${c.column_name}`).join(', ')}
         from orders o cross join generate_series(1, ${ROWS}) n where o.id = $1`,
      [placed.order.id],
    );
    await shop.query(
      `insert into audit_logs (occurred_at, category, action, outcome, actor_type)
       select now() - n * interval '1 second', case when n % 4 = 0 then 'order' else 'system' end,
              'plan.action', 'success', 'system'
         from generate_series(1, ${ROWS}) n`,
    );
    await shop.query('analyze orders');
    await shop.query('analyze audit_logs');
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  /**
   * Walks a list with `keysetPage` and explains the exact statement of the first page, of a page
   * deep into the list (30 pages in) and of the way back from it. The statement is put together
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
    const plans: Record<'first' | 'later' | 'back', string[]> = { first: [], later: [], back: [] };
    const run = (cursor: string | undefined, into: keyof typeof plans) =>
      keysetPage({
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
          plans[into] = nodesOf(explained.rows[0]['QUERY PLAN'][0].Plan as PlanNode).map(
            (node) => `${node['Node Type']}${node['Index Name'] ? ` ${node['Index Name']}` : ''}`,
          );
          return (await shop.database.pool.query(text, params)).rows;
        },
      });
    const first = await run(undefined, 'first');
    let later = first;
    for (let step = 0; step < 30 && later.nextCursor; step += 1) {
      later = await run(later.nextCursor, 'later');
    }
    expect(later.prevCursor).not.toBeNull();
    await run(later.prevCursor ?? undefined, 'back');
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
      }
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
      }
    }
  });
});
