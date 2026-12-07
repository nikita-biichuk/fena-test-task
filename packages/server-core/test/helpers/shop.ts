import { createHash, randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { browserRequest } from './http';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  placeOrderResponseSchema,
  quoteSchema,
  type PlaceOrderResponse,
} from '@fena-test-task/shared';
import { SESSION_COOKIE_NAME } from '../../src/modules/auth';
import { CatalogService, type ProductInput } from '../../src/modules/catalog';
import { CustomerLifecycleService, CustomersService } from '../../src/modules/customers';
import { DatabaseService } from '../../src/infrastructure/database';

type Customer = Awaited<ReturnType<CustomersService['upsertByEmail']>>;

/** One cart line as tests send it. */
export interface CartItem {
  productId: string;
  quantity: number;
}

/**
 * Small helpers for integration tests that need shop data: customers, products, coupons, sessions
 * and a placed order. Build it once per test file from the running API app. The app must run with
 * `TRUST_PROXY=true`, so every request can pick its own client IP and no rate limit gets in the way.
 */
export function createShopHarness(api: NestExpressApplication) {
  const database = api.get(DatabaseService);
  const customers = api.get(CustomersService);
  const lifecycle = api.get(CustomerLifecycleService);
  const catalog = api.get(CatalogService);
  let ipCounter = 0;

  const http = () => browserRequest(api.getHttpServer());
  const freshIp = () => `10.7.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  const query = async (sql: string, params: unknown[] = []) =>
    (await database.pool.query(sql, params)).rows;
  const count = async (sql: string, params: unknown[] = []): Promise<number> =>
    Number((await query(sql, params))[0]?.n);

  const newCustomer = (country: 'GB' | 'IE' = 'GB'): Promise<Customer> =>
    customers.upsertByEmail({
      name: 'Ada Buyer',
      email: `buyer-${randomUUID()}@example.com`,
      deliveryCountry: country,
      orderCurrency: country === 'GB' ? 'GBP' : 'EUR',
    });

  const newProduct = (overrides: Partial<ProductInput> = {}) =>
    catalog.upsertByName({
      name: `Test product ${randomUUID()}`,
      shortDescription: 'A product made for a test.',
      inStock: 10,
      allowSellingWhenOutOfStock: false,
      category: null,
      priceList: { gbpMinor: 10000, eurMinor: 12000 },
      ...overrides,
    });

  const stockOf = async (productId: string): Promise<number> =>
    (await query('select in_stock s from products where id = $1', [productId]))[0].s;

  /** Creates a coupon with a fresh code and assigns it to the given customers. */
  const newCoupon = async (
    options: { percent?: number; max?: number | null; for?: Customer[] } = {},
  ): Promise<string> => {
    const code = `T${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`;
    const [row] = await query(
      `insert into coupons (code, discount_percentage, max_redemptions) values ($1, $2, $3) returning id`,
      [code, options.percent ?? 10, options.max ?? null],
    );
    for (const customer of options.for ?? []) {
      await query('insert into customer_coupons (coupon_id, customer_id) values ($1, $2)', [
        row.id,
        customer.id,
      ]);
    }
    return code;
  };

  /** A real session row for the customer, and the cookie that carries it. */
  const sessionCookie = async (kind: 'customer' | 'admin', subjectId: string): Promise<string> => {
    const raw = randomUUID() + randomUUID();
    await query(
      `insert into sessions (session_hash, kind, subject_id, expires_at)
       values ($1, $2, $3, now() + interval '1 day')`,
      [createHash('sha256').update(raw).digest('hex'), kind, subjectId],
    );
    return `${SESSION_COOKIE_NAME}=${raw}`;
  };

  /** The seeded admin (run `seedAdminAccounts` first) and a real session cookie for them. */
  const adminSession = async (): Promise<{ id: string; cookie: string }> => {
    const [row] = await query(`select id from admins where email = 'seed-admin@example.com'`);
    return { id: row.id, cookie: await sessionCookie('admin', row.id) };
  };

  /** Starts a request to the API as the admin who owns the cookie, from a fresh client IP. */
  const asAdmin =
    (cookie: string) => (verb: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) =>
      http()[verb](path).set('Cookie', cookie).set('X-Forwarded-For', freshIp());

  /** Quotes the cart, then posts the order with that quote's fingerprint and answers whatever came back. */
  const postOrder = async (customer: Customer, items: CartItem[], couponCode?: string) => {
    const body = { email: customer.email, items, ...(couponCode ? { couponCode } : {}) };
    const quote = quoteSchema.parse(
      (
        await http()
          .post('/api/orders/quote')
          .set('X-Forwarded-For', freshIp())
          .send(body)
          .expect(200)
      ).body,
    );
    return http()
      .post('/api/orders')
      .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
      .set('X-Forwarded-For', freshIp())
      .send({ ...body, fingerprint: quote.fingerprint });
  };

  /** Quotes the cart, then places the order with that quote's fingerprint (expects 201). */
  const placeOrder = async (
    customer: Customer,
    items: CartItem[],
    couponCode?: string,
  ): Promise<PlaceOrderResponse> => {
    const response = await postOrder(customer, items, couponCode);
    if (response.status !== 201) {
      throw new Error(`expected 201 "Created", got ${response.status}: ${response.text}`);
    }
    return placeOrderResponseSchema.parse(response.body);
  };

  /** Pays an order as the holder of its private link (`simulate` picks the result). */
  const payWithToken = (
    placed: PlaceOrderResponse,
    simulate: 'success' | 'failure' = 'success',
    key: string = randomUUID(),
    ip: string = freshIp(),
  ) =>
    http()
      .post(`/api/orders/${placed.order.id}/pay`)
      .set('X-Forwarded-For', ip)
      .set(ORDER_TOKEN_HEADER, placed.accessToken)
      .set(IDEMPOTENCY_KEY_HEADER, key)
      .send({ simulate });

  return {
    http,
    freshIp,
    query,
    count,
    newCustomer,
    newProduct,
    newCoupon,
    stockOf,
    sessionCookie,
    adminSession,
    asAdmin,
    placeOrder,
    postOrder,
    payWithToken,
    database,
    customers,
    lifecycle,
    catalog,
  };
}

/** The harness type, for helpers that take it. */
export type ShopHarness = ReturnType<typeof createShopHarness>;
