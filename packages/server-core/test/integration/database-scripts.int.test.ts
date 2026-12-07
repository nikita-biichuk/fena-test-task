import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { Pool } from 'pg';
import { withDatabaseName } from '../helpers/test-env';

const run = promisify(execFile);
const packageDir = resolve(import.meta.dirname, '../..');

// These tests run the real `pnpm db:*` scripts against an empty database.
describe('database scripts', () => {
  let admin: Pool;
  let pool: Pool;
  let databaseName: string;
  let env: NodeJS.ProcessEnv;

  const script = (name: string, ...args: string[]) =>
    run('pnpm', ['exec', 'tsx', `src/cli/${name}.ts`, ...args], { cwd: packageDir, env });

  const count = async (table: string): Promise<number> =>
    (await pool.query(`select count(*)::int as n from ${table}`)).rows[0].n;

  const counts = async () => ({
    admins: await count('admins'),
    customers: await count('customers'),
    coupons: await count('coupons'),
    customer_coupons: await count('customer_coupons'),
    products: await count('products'),
    settings: await count('settings'),
    email_templates: await count('email_templates'),
    audit_logs: await count('audit_logs'),
    email_outbox: await count('email_outbox'),
  });

  beforeAll(async () => {
    const infra = inject('infra');
    databaseName = `cli_${randomBytes(6).toString('hex')}`;
    admin = new Pool({ connectionString: infra.postgresUrl, max: 1 });
    await admin.query(`create database ${databaseName}`);
    const url = withDatabaseName(infra.postgresUrl, databaseName);
    pool = new Pool({ connectionString: url, max: 2 });
    env = {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: url,
      REDIS_URL: infra.redisUrl,
    };
  });

  afterAll(async () => {
    await pool.end();
    await admin.query(`drop database if exists ${databaseName} with (force)`);
    await admin.end();
  });

  it('migrates an empty database', async () => {
    await script('migrate');
    const tables = await pool.query(
      `select table_name from information_schema.tables where table_schema = 'public' order by 1`,
    );
    expect(tables.rows.map((row) => row.table_name)).toEqual([
      'admins',
      'audit_logs',
      'coupon_redemptions',
      'coupons',
      'customer_coupons',
      'customers',
      'email_outbox',
      'email_templates',
      'idempotency_keys',
      'login_tokens',
      'order_lines',
      'orders',
      'payment_attempts',
      'products',
      'refunds',
      'sessions',
      'settings',
      'support_tickets',
    ]);
  });

  it('seeds, and a second seed leaves every table count unchanged', async () => {
    await script('seed');
    const first = await counts();
    expect(first).toMatchObject({
      admins: 1,
      customers: 2,
      coupons: 5,
      customer_coupons: 6,
      products: 8,
      settings: 6,
      email_templates: 7,
    });

    await script('seed');
    expect(await counts()).toEqual(first);
  });

  it('seeds the customers of the brief', async () => {
    const result = await pool.query(
      `select email, delivery_country, order_currency, completed_orders_count, abandoned_orders_count from customers order by email`,
    );
    expect(result.rows).toEqual([
      {
        email: 'seed-customer-gb@example.com',
        delivery_country: 'GB',
        order_currency: 'GBP',
        completed_orders_count: 0,
        abandoned_orders_count: 0,
      },
      {
        email: 'seed-customer-ie@example.com',
        delivery_country: 'IE',
        order_currency: 'EUR',
        completed_orders_count: 0,
        abandoned_orders_count: 0,
      },
    ]);
  });

  it("seeds the brief's coupons into their own tables, assigned to the seed customers", async () => {
    const coupons = await pool.query(
      `select code, discount_percentage, category, max_redemptions, expires_at < now() as expired
       from coupons order by code`,
    );
    expect(coupons.rows).toEqual([
      {
        code: 'ELECTRO15',
        discount_percentage: 15,
        category: 'electronics',
        max_redemptions: null,
        expired: null,
      },
      {
        code: 'FURNITURE20',
        discount_percentage: 20,
        category: 'furniture',
        max_redemptions: null,
        expired: null,
      },
      {
        code: 'OLD25',
        discount_percentage: 25,
        category: null,
        max_redemptions: null,
        expired: true,
      },
      {
        code: 'ONCE50',
        discount_percentage: 50,
        category: null,
        max_redemptions: 1,
        expired: null,
      },
      {
        code: 'WELCOME10',
        discount_percentage: 10,
        category: null,
        max_redemptions: null,
        expired: null,
      },
    ]);
    const assigned = await pool.query(
      `select c.code, cu.email from customer_coupons cc
       join coupons c on c.id = cc.coupon_id join customers cu on cu.id = cc.customer_id
       order by c.code, cu.email`,
    );
    expect(assigned.rows.map((row) => `${row.code} ${row.email}`)).toEqual([
      'ELECTRO15 seed-customer-ie@example.com',
      'FURNITURE20 seed-customer-gb@example.com',
      'OLD25 seed-customer-gb@example.com',
      'ONCE50 seed-customer-gb@example.com',
      'WELCOME10 seed-customer-gb@example.com',
      'WELCOME10 seed-customer-ie@example.com',
    ]);
  });

  it('seeds the first admin', async () => {
    const result = await pool.query(`select email, name from admins`);
    expect(result.rows).toEqual([{ email: 'seed-admin@example.com', name: 'Seed Admin' }]);
  });

  it('seeds products that cover every business rule', async () => {
    const { rows } = await pool.query(`select * from products`);
    const has = (predicate: (row: Record<string, unknown>) => boolean) => rows.some(predicate);

    expect(has((p) => p.price_gbp_minor !== null && p.price_eur_minor === null)).toBe(true); // GBP only
    expect(has((p) => p.price_gbp_minor === null && p.price_eur_minor !== null)).toBe(true); // EUR only
    expect(has((p) => p.in_stock === 0 && p.allow_selling_when_out_of_stock === false)).toBe(true);
    expect(has((p) => p.in_stock === 0 && p.allow_selling_when_out_of_stock === true)).toBe(true);
    expect(has((p) => p.in_stock === 1)).toBe(true);
    expect(has((p) => p.category === null)).toBe(true);
    expect(has((p) => p.category === 'furniture')).toBe(true);
    expect(has((p) => p.category === 'electronics')).toBe(true);
    // Prices are integer minor units.
    for (const p of rows) {
      for (const price of [p.price_gbp_minor, p.price_eur_minor]) {
        expect(price === null || Number.isInteger(price)).toBe(true);
      }
    }
  });

  it('never overwrites a setting or template an admin edited, nor an order counter or stock', async () => {
    await pool.query(
      `update settings set value = '15'::jsonb, updated_by = 'admin-1' where key = 'orderExpiryMinutes'`,
    );
    await pool.query(`update email_templates set subject = 'Edited {{name}}' where type = 'test'`);
    await pool.query(
      `update customers set completed_orders_count = 4 where email = 'seed-customer-gb@example.com'`,
    );
    await pool.query(`update products set in_stock = 3 where name = 'Oak Coffee Table'`);

    await script('seed');

    expect(
      (await pool.query(`select value from settings where key = 'orderExpiryMinutes'`)).rows[0]
        .value,
    ).toBe(15);
    expect(
      (await pool.query(`select subject from email_templates where type = 'test'`)).rows[0].subject,
    ).toBe('Edited {{name}}');
    expect(
      (
        await pool.query(
          `select completed_orders_count c from customers where email = 'seed-customer-gb@example.com'`,
        )
      ).rows[0].c,
    ).toBe(4);
    expect(
      (await pool.query(`select in_stock s from products where name = 'Oak Coffee Table'`)).rows[0]
        .s,
    ).toBe(3);
  });

  it('seeds only the named parts and rejects an unknown name', async () => {
    await pool.query(`delete from customers`);
    await script('seed', 'customers');
    expect(await count('customers')).toBe(2);
    await expect(script('seed', 'nope')).rejects.toMatchObject({ code: 1 });
  });

  it('db:reset returns everything to the seeded defaults', async () => {
    await pool.query(`update settings set value = '15'::jsonb`);
    await pool.query(
      `insert into customers (name, email, delivery_country, order_currency) values ('Extra', 'extra@example.com', 'GB', 'GBP')`,
    );
    await pool.query(
      `insert into audit_logs (category, action, outcome, actor_type) values ('system', 'system.setting_updated', 'success', 'system')`,
    );

    await script('reset');

    expect(await counts()).toEqual({
      admins: 1,
      customers: 2,
      coupons: 5,
      customer_coupons: 6,
      products: 8,
      settings: 6,
      email_templates: 7,
      audit_logs: 0,
      email_outbox: 0,
    });
    expect(
      (await pool.query(`select value from settings where key = 'orderExpiryMinutes'`)).rows[0]
        .value,
    ).toBe(10);
  });

  it('refuses db:reset in production', async () => {
    await expect(
      run('pnpm', ['exec', 'tsx', 'src/cli/reset.ts'], {
        cwd: packageDir,
        env: { ...env, NODE_ENV: 'production' },
      }),
    ).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('refuses') });
  });

  it('fails with a message naming a missing env variable', async () => {
    const withoutDatabase = { ...env };
    delete withoutDatabase['DATABASE_URL'];
    await expect(
      run('pnpm', ['exec', 'tsx', 'src/cli/migrate.ts'], { cwd: packageDir, env: withoutDatabase }),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining('DATABASE_URL is required'),
    });
  });
});
