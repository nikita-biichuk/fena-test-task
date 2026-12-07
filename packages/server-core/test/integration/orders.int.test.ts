import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  orderSchema,
  placeOrderResponseSchema,
  problemDetailsSchema,
  productListResponseSchema,
  quoteSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { browserRequest } from '../helpers/http';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { SESSION_COOKIE_NAME } from '../../src/modules/auth';
import { CatalogService, seedProducts, type ProductInput } from '../../src/modules/catalog';
import { COUPON_SEED_CUSTOMER_EMAILS, seedCoupons } from '../../src/modules/coupons';
import {
  CustomersService,
  findCustomerIdsByEmail,
  seedCustomers,
} from '../../src/modules/customers';
import { requestHash } from '../../src/infrastructure/idempotency';
import { DatabaseService, createDatabase } from '../../src/infrastructure/database';
import { seedSettings, SettingsService } from '../../src/modules/settings';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

type Customer = Awaited<ReturnType<CustomersService['upsertByEmail']>>;
interface Item {
  productId: string;
  quantity: number;
}

describe('catalog and ordering', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let database: DatabaseService;
  let customers: CustomersService;
  let catalog: CatalogService;
  let settings: SettingsService;
  let ipCounter = 0;

  const http = () => browserRequest(api.getHttpServer());
  // TRUST_PROXY=true below, so every request picks its own client IP and no limit gets in the way.
  const freshIp = () => `10.2.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  const query = async (sql: string, params: unknown[] = []) =>
    (await database.pool.query(sql, params)).rows;
  const count = async (sql: string, params: unknown[] = []): Promise<number> =>
    Number((await query(sql, params))[0]?.n);

  const newCustomer = async (country: 'GB' | 'IE' = 'GB'): Promise<Customer> =>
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
    options: {
      percent?: number;
      category?: 'furniture' | 'electronics' | null;
      max?: number | null;
      expired?: boolean;
      for?: Customer[];
    } = {},
  ): Promise<string> => {
    const code = `T${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`;
    const [row] = await query(
      `insert into coupons (code, discount_percentage, category, max_redemptions, expires_at)
       values ($1, $2, $3, $4, $5) returning id`,
      [
        code,
        options.percent ?? 10,
        options.category ?? null,
        options.max ?? null,
        options.expired ? new Date('2020-01-01') : null,
      ],
    );
    for (const customer of options.for ?? []) {
      await query('insert into customer_coupons (coupon_id, customer_id) values ($1, $2)', [
        row.id,
        customer.id,
      ]);
    }
    return code;
  };

  /** A real session row for the principal, and the cookie that carries it. */
  const sessionCookie = async (kind: 'customer' | 'admin', subjectId: string): Promise<string> => {
    const raw = randomUUID() + randomUUID();
    await query(
      `insert into sessions (session_hash, kind, subject_id, expires_at)
       values ($1, $2, $3, now() + interval '1 day')`,
      [sha256(raw), kind, subjectId],
    );
    return `${SESSION_COOKIE_NAME}=${raw}`;
  };

  const quoteAs = (customer: Customer, items: Item[], couponCode?: string) =>
    http()
      .post('/api/orders/quote')
      .set('X-Forwarded-For', freshIp())
      .send({ email: customer.email, items, ...(couponCode ? { couponCode } : {}) });

  /** Quotes the cart, then places the order with the fingerprint that quote returned. */
  const placeAs = async (customer: Customer, items: Item[], couponCode?: string) => {
    const quote = quoteSchema.parse((await quoteAs(customer, items, couponCode).expect(200)).body);
    return http()
      .post('/api/orders')
      .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
      .set('X-Forwarded-For', freshIp())
      .send({
        email: customer.email,
        items,
        fingerprint: quote.fingerprint,
        ...(couponCode ? { couponCode } : {}),
      });
  };

  const placed = async (customer: Customer, items: Item[], couponCode?: string) =>
    placeOrderResponseSchema.parse(await (await placeAs(customer, items, couponCode)).body);

  const problem = (response: request.Response) => problemDetailsSchema.parse(response.body);

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    database = api.get(DatabaseService);
    customers = api.get(CustomersService);
    catalog = api.get(CatalogService);
    settings = api.get(SettingsService);
    const db = createDatabase(database.pool);
    await seedSettings(db);
    await seedCustomers(db);
    await seedProducts(db);
    await seedAdminAccounts(db);
    await seedCoupons(db, await findCustomerIdsByEmail(db, COUPON_SEED_CUSTOMER_EMAILS));
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('the products page', () => {
    const list = (country?: string, cookie?: string) => {
      const req = http().get(`/api/products${country ? `?country=${country}` : ''}`);
      if (cookie) req.set('Cookie', cookie);
      return req;
    };
    const named = (body: ReturnType<typeof productListResponseSchema.parse>, name: string) =>
      body.products.find((product) => product.name === name)!;

    it('lists every product with its VAT inclusive price for a GB guest by default', async () => {
      const response = await list().expect(200);
      const body = productListResponseSchema.parse(response.body);
      expect(body).toMatchObject({ country: 'GB', currency: 'GBP', vatRatePercent: 20 });
      expect(body.products).toHaveLength(8);
      // 12900 net + 20% = 15480, 499 + 20% = 598.8 rounded half up to 599
      expect(named(body, 'Oak Coffee Table')).toMatchObject({
        unitPriceMinor: 15480,
        available: true,
        category: 'furniture',
        stockStatus: 'in_stock',
      });
      expect(named(body, 'Reusable Shopping Bag').unitPriceMinor).toBe(599);
      expect(named(body, 'Reusable Shopping Bag').category).toBeNull();
    });

    it('prices an IE guest in euros with 23% VAT, from the vatRates setting', async () => {
      const body = productListResponseSchema.parse((await list('IE').expect(200)).body);
      expect(body).toMatchObject({ country: 'IE', currency: 'EUR', vatRatePercent: 23 });
      // 14900 + 23% = 18327; 549 + 23% = 675.27 -> 675
      expect(named(body, 'Oak Coffee Table').unitPriceMinor).toBe(18327);
      expect(named(body, 'Reusable Shopping Bag').unitPriceMinor).toBe(675);
    });

    it('marks a product with no price in the shown currency, and sold out ones, unavailable', async () => {
      const gb = productListResponseSchema.parse((await list('GB').expect(200)).body);
      expect(named(gb, 'Dublin Writing Desk')).toMatchObject({
        unitPriceMinor: null,
        available: false,
        unavailableReason: 'no_price',
      });
      expect(named(gb, 'Limited Edition Monitor')).toMatchObject({
        available: false,
        unavailableReason: 'out_of_stock',
        stockStatus: 'out_of_stock',
      });
      expect(named(gb, 'Pre-order Gaming Laptop')).toMatchObject({
        available: true,
        stockStatus: 'backorder',
      });
      expect(named(gb, 'Last One Floor Lamp')).toMatchObject({
        available: true,
        stockStatus: 'low_stock',
        inStock: 1,
      });
      const ie = productListResponseSchema.parse((await list('IE').expect(200)).body);
      expect(named(ie, 'Chesterfield Sofa (UK range)')).toMatchObject({
        available: false,
        unavailableReason: 'no_price',
      });
    });

    it('shows a logged in customer their own currency and country, whatever the picker says', async () => {
      const irish = await newCustomer('IE');
      const cookie = await sessionCookie('customer', irish.id);
      const body = productListResponseSchema.parse((await list('GB', cookie).expect(200)).body);
      expect(body).toMatchObject({ country: 'IE', currency: 'EUR', vatRatePercent: 23 });
    });

    it('ignores an admin session and rejects an unknown country', async () => {
      const [admin] = await query('select id from admins limit 1');
      const cookie = await sessionCookie('admin', admin.id);
      expect((await list('IE', cookie).expect(200)).body).toMatchObject({ country: 'IE' });
      await list('FR').expect(400);
    });
  });

  describe('the checkout email lookup', () => {
    const lookup = (email: string, ip = freshIp()) =>
      http().post('/api/checkout/customer').set('X-Forwarded-For', ip).send({ email });

    it('answers an unknown email with 404 and the agreed message', async () => {
      const response = await lookup(`nobody-${randomUUID()}@example.com`).expect(404);
      expect(problem(response)).toMatchObject({
        status: 404,
        code: 'CUSTOMER_NOT_FOUND',
        detail: 'No account found for this email. Use the email registered with your account.',
      });
    });

    it('returns only the currency and country of a known customer, ignoring case and spaces', async () => {
      const customer = await newCustomer('IE');
      await query(
        `insert into coupons (code, discount_percentage) values ('SECRETLEAK', 5) on conflict do nothing`,
      );
      const response = await lookup(`  ${customer.email.toUpperCase()} `).expect(200);
      expect(response.body).toEqual({ orderCurrency: 'EUR', deliveryCountry: 'IE' });
      const text = JSON.stringify(response.body);
      for (const secret of [customer.id, customer.name, customer.email, 'SECRETLEAK']) {
        expect(text).not.toContain(secret);
      }
    });

    it('is limited to 10 per IP per minute, with Retry-After, and the limit is per IP', async () => {
      const ip = freshIp();
      const customer = await newCustomer();
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await lookup(customer.email, ip).expect(200);
      }
      const refused = await lookup(customer.email, ip).expect(429);
      expect(problem(refused).code).toBe('RATE_LIMITED');
      expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
      await lookup(customer.email).expect(200); // another IP is fine
    });

    it('audits a failed lookup without the email, and charges unknown emails of a guest quote to the same budget', async () => {
      const ip = freshIp();
      const unknown = `ghost-${randomUUID()}@example.com`;
      const product = await newProduct();
      const guestQuote = () =>
        http()
          .post('/api/orders/quote')
          .set('X-Forwarded-For', ip)
          .send({ email: unknown, items: [{ productId: product.id, quantity: 1 }] });
      for (let attempt = 0; attempt < 10; attempt += 1) await guestQuote().expect(404);
      await guestQuote().expect(429);
      await lookup(unknown, ip).expect(429);

      const audit = await query(
        `select outcome, actor_type, metadata from audit_logs
          where action = 'customer.lookup_failed' and metadata->>'ip' = $1`,
        [ip],
      );
      expect(audit.length).toBeGreaterThanOrEqual(10);
      expect(audit[0]).toMatchObject({ outcome: 'failure', actor_type: 'anonymous' });
      expect(JSON.stringify(audit)).not.toContain(unknown);
    });
  });

  describe('the quote', () => {
    it('prices a GBP customer with GB VAT: per line net, VAT and total, then the order totals', async () => {
      const customer = await newCustomer('GB');
      const table = await newProduct({ priceList: { gbpMinor: 12900, eurMinor: 14900 } });
      const bag = await newProduct({ priceList: { gbpMinor: 499, eurMinor: 549 } });
      const quote = quoteSchema.parse(
        (
          await quoteAs(customer, [
            { productId: table.id, quantity: 2 },
            { productId: bag.id, quantity: 3 },
          ]).expect(200)
        ).body,
      );
      expect(quote).toMatchObject({ currency: 'GBP', country: 'GB', vatRatePercent: 20 });
      expect(quote.lines[0]).toMatchObject({
        unitPriceMinor: 12900,
        quantity: 2,
        subtotalMinor: 25800,
        discountMinor: 0,
        netMinor: 25800,
        vatMinor: 5160,
        totalMinor: 30960,
      });
      // 3 x 499 = 1497 net, VAT 299.4 -> 299, so the line is 1796 although 3 x the shown 599 is 1797.
      expect(quote.lines[1]).toMatchObject({ netMinor: 1497, vatMinor: 299, totalMinor: 1796 });
      expect(quote).toMatchObject({
        subtotalMinor: 27297,
        discountMinor: 0,
        netMinor: 27297,
        vatMinor: 5459,
        totalMinor: 32756,
      });
    });

    it('prices an IE customer in euros with 23% VAT', async () => {
      const customer = await newCustomer('IE');
      const table = await newProduct({ priceList: { gbpMinor: 12900, eurMinor: 14900 } });
      const quote = quoteSchema.parse(
        (await quoteAs(customer, [{ productId: table.id, quantity: 1 }]).expect(200)).body,
      );
      expect(quote).toMatchObject({
        currency: 'EUR',
        country: 'IE',
        vatRatePercent: 23,
        netMinor: 14900,
        vatMinor: 3427,
        totalMinor: 18327,
      });
    });

    it('takes the VAT rate from the settings at quote time', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct();
      await settings.update('vatRates', { GB: 5, IE: 23 }, { type: 'system' });
      try {
        const quote = quoteSchema.parse(
          (await quoteAs(customer, [{ productId: product.id, quantity: 1 }]).expect(200)).body,
        );
        expect(quote).toMatchObject({ vatRatePercent: 5, vatMinor: 500, totalMinor: 10500 });
      } finally {
        await settings.update('vatRates', { GB: 20, IE: 23 }, { type: 'system' });
      }
    });

    it('uses the logged in customer, not the email or country in the body', async () => {
      const customer = await newCustomer('GB');
      const other = await newCustomer('IE');
      const product = await newProduct();
      const cookie = await sessionCookie('customer', customer.id);
      const response = await http()
        .post('/api/orders/quote')
        .set('Cookie', cookie)
        .send({
          email: other.email,
          country: 'IE',
          items: [{ productId: product.id, quantity: 1 }],
        })
        .expect(200);
      expect(response.body).toMatchObject({ currency: 'GBP', country: 'GB' });
    });

    it('gives a guest a price preview from a country alone, but no coupons', async () => {
      const product = await newProduct();
      const items = [{ productId: product.id, quantity: 1 }];
      const preview = await http()
        .post('/api/orders/quote')
        .set('X-Forwarded-For', freshIp())
        .send({ country: 'IE', items })
        .expect(200);
      expect(preview.body).toMatchObject({ currency: 'EUR', totalMinor: 14760 });
      const withCoupon = await http()
        .post('/api/orders/quote')
        .send({ country: 'IE', items, couponCode: 'WELCOME10' })
        .expect(400);
      expect(problem(withCoupon).errors?.[0]?.path).toBe('couponCode');
      await http().post('/api/orders/quote').send({ items }).expect(400);
    });

    it('applies a category coupon only to matching lines, and the discount comes before VAT', async () => {
      const customer = await newCustomer('GB');
      const sofa = await newProduct({ category: 'furniture', priceList: { gbpMinor: 80000 } });
      const tv = await newProduct({ category: 'electronics', priceList: { gbpMinor: 50000 } });
      const code = await newCoupon({ percent: 20, category: 'furniture', for: [customer] });
      const quote = quoteSchema.parse(
        (
          await quoteAs(
            customer,
            [
              { productId: sofa.id, quantity: 1 },
              { productId: tv.id, quantity: 1 },
            ],
            code.toLowerCase(),
          ).expect(200)
        ).body,
      );
      expect(quote.coupon).toEqual({ code, discountPercentage: 20, category: 'furniture' });
      expect(quote.lines[0]).toMatchObject({
        discountMinor: 16000,
        netMinor: 64000,
        vatMinor: 12800,
        totalMinor: 76800,
      });
      expect(quote.lines[1]).toMatchObject({ discountMinor: 0, netMinor: 50000, vatMinor: 10000 });
      expect(quote).toMatchObject({
        subtotalMinor: 130000,
        discountMinor: 16000,
        netMinor: 114000,
        vatMinor: 22800,
        totalMinor: 136800,
      });
    });

    describe('coupon rejections, each with its own reason', () => {
      const reject = async (
        customer: Customer,
        couponCode: string,
        items: Item[],
        code: string,
      ) => {
        const response = await quoteAs(customer, items, couponCode).expect(422);
        expect(problem(response).code).toBe(code);
        return response;
      };

      it('unknown', async () => {
        const customer = await newCustomer();
        const product = await newProduct();
        await reject(
          customer,
          'NOSUCHCODE',
          [{ productId: product.id, quantity: 1 }],
          'COUPON_UNKNOWN',
        );
      });

      it('not assigned to this customer: a guest who named the email gets the answer for an unknown code, the logged in customer the real reason', async () => {
        const customer = await newCustomer();
        const product = await newProduct();
        const items = [{ productId: product.id, quantity: 1 }];
        const code = await newCoupon({ for: [await newCustomer()] });
        await reject(customer, code, items, 'COUPON_UNKNOWN');
        const guestMessage = problem(await quoteAs(customer, items, code).expect(422)).detail;
        const unknownMessage = problem(
          await quoteAs(customer, items, 'NOSUCHCODE').expect(422),
        ).detail;
        expect(guestMessage).toBe(unknownMessage);

        const session = await http()
          .post('/api/orders/quote')
          .set('Cookie', await sessionCookie('customer', customer.id))
          .send({ items, couponCode: code })
          .expect(422);
        expect(problem(session).code).toBe('COUPON_NOT_ASSIGNED');

        // Placing an order answers the same way as quoting does.
        const place = await http()
          .post('/api/orders')
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .set('X-Forwarded-For', freshIp())
          .send({ email: customer.email, items, fingerprint: 'x'.repeat(64), couponCode: code })
          .expect(422);
        expect(problem(place).code).toBe('COUPON_UNKNOWN');
      });

      it('expired', async () => {
        const customer = await newCustomer();
        const product = await newProduct();
        const code = await newCoupon({ expired: true, for: [customer] });
        await reject(customer, code, [{ productId: product.id, quantity: 1 }], 'COUPON_EXPIRED');
      });

      it('a category coupon with no matching line in the cart', async () => {
        const customer = await newCustomer();
        const product = await newProduct({ category: 'furniture' });
        const code = await newCoupon({ category: 'electronics', for: [customer] });
        await reject(
          customer,
          code,
          [{ productId: product.id, quantity: 1 }],
          'COUPON_NO_MATCHING_LINES',
        );
      });

      it('no redemptions left', async () => {
        const first = await newCustomer();
        const second = await newCustomer();
        const product = await newProduct();
        const items = [{ productId: product.id, quantity: 1 }];
        const code = await newCoupon({ max: 1, for: [first, second] });
        await placed(first, items, code);
        await reject(second, code, items, 'COUPON_EXHAUSTED');
      });

      it('the seeded coupons behave as documented', async () => {
        const [gb] = await query(`select id from customers where email = $1`, [
          'seed-customer-gb@example.com',
        ]);
        const gbCustomer = (await customers.findById(gb.id))!;
        const product = await newProduct({ category: 'furniture' });
        const items = [{ productId: product.id, quantity: 1 }];
        await reject(gbCustomer, 'OLD25', items, 'COUPON_EXPIRED');
        await reject(gbCustomer, 'ELECTRO15', items, 'COUPON_UNKNOWN');
        await quoteAs(gbCustomer, items, 'FURNITURE20').expect(200);
        await quoteAs(gbCustomer, items, 'WELCOME10').expect(200);
      });
    });

    it('refuses a product with no price in the currency, one out of stock, and a quantity over the limit', async () => {
      const customer = await newCustomer('IE');
      const gbOnly = await newProduct({ priceList: { gbpMinor: 5000 } });
      const lowStock = await newProduct({ inStock: 1 });
      const price = await quoteAs(customer, [{ productId: gbOnly.id, quantity: 1 }]).expect(422);
      expect(problem(price)).toMatchObject({ code: 'PRICE_UNAVAILABLE' });
      expect(price.body.detail).toContain(gbOnly.name);
      expect(price.body.productName).toBe(gbOnly.name);

      const stock = await quoteAs(customer, [{ productId: lowStock.id, quantity: 2 }]).expect(409);
      expect(problem(stock).code).toBe('OUT_OF_STOCK');
      expect(stock.body.detail).toContain(lowStock.name);

      const tooMany = await quoteAs(customer, [{ productId: lowStock.id, quantity: 100 }]).expect(
        400,
      );
      expect(problem(tooMany).errors?.[0]?.path).toBe('items.0.quantity');
      await quoteAs(customer, [{ productId: randomUUID(), quantity: 1 }]).expect(422);
    });

    it('rejects a cart that names a product twice or is empty, and gives an admin a preview only', async () => {
      const customer = await newCustomer();
      const product = await newProduct();
      await quoteAs(customer, [
        { productId: product.id, quantity: 1 },
        { productId: product.id, quantity: 2 },
      ]).expect(400);
      await quoteAs(customer, []).expect(400);
      const [admin] = await query('select id from admins limit 1');
      const adminCookie = await sessionCookie('admin', admin.id);
      const items = [{ productId: product.id, quantity: 1 }];
      await http().post('/api/orders/quote').set('Cookie', adminCookie).send({ items }).expect(400);
      // D-6: an admin cannot quote for a customer by email (the customer's prices stay private).
      const forbidden = await http()
        .post('/api/orders/quote')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', freshIp())
        .send({ email: customer.email, items })
        .expect(403);
      expect(problem(forbidden).code).toBe('FORBIDDEN');
      await http()
        .post('/api/orders/quote')
        .set('Cookie', adminCookie)
        .send({ country: 'GB', items })
        .expect(200);
    });
  });

  describe('placing an order', () => {
    it('creates a pending order with snapshots, reserves stock and the coupon, and audits it', async () => {
      const customer = await newCustomer('GB');
      const sofa = await newProduct({
        category: 'furniture',
        inStock: 5,
        priceList: { gbpMinor: 80000 },
      });
      const bag = await newProduct({ inStock: 20, priceList: { gbpMinor: 499 } });
      const code = await newCoupon({ percent: 10, max: 5, for: [customer] });
      await settings.update('orderExpiryMinutes', 15, { type: 'system' });
      let result;
      try {
        result = await placed(
          customer,
          [
            { productId: sofa.id, quantity: 1 },
            { productId: bag.id, quantity: 3 },
          ],
          code,
        );
      } finally {
        await settings.update('orderExpiryMinutes', 10, { type: 'system' });
      }
      const { order, accessToken } = result;

      expect(order).toMatchObject({
        status: 'pending',
        email: customer.email,
        currency: 'GBP',
        country: 'GB',
        vatRatePercent: 20,
        coupon: { code, discountPercentage: 10, category: null },
        subtotalMinor: 81497,
        discountMinor: 8150, // 8000 + 149.7 -> 150
        netMinor: 73347,
        vatMinor: 14669, // 14400 + 269, each line on its own
        totalMinor: 88016,
      });
      expect(order.lines).toHaveLength(2);
      expect(order.lines[0]).toMatchObject({
        name: sofa.name,
        unitPriceMinor: 80000,
        quantity: 1,
        discountMinor: 8000,
        netMinor: 72000,
        vatMinor: 14400,
        totalMinor: 86400,
      });
      expect(order.lines[1]).toMatchObject({
        name: bag.name,
        quantity: 3,
        subtotalMinor: 1497,
        discountMinor: 150,
        netMinor: 1347,
        vatMinor: 269,
        totalMinor: 1616,
      });
      expect(order.totalMinor).toBe(order.lines.reduce((sum, line) => sum + line.totalMinor, 0));
      expect(order.vatMinor).toBe(order.lines.reduce((sum, line) => sum + line.vatMinor, 0));

      const [row] = await query('select * from orders where id = $1', [order.id]);
      expect(row).toMatchObject({
        payment_status: 'pending',
        customer_id: customer.id,
        customer_email: customer.email,
        coupon_code: code,
      });
      // expires_at comes from the orderExpiryMinutes setting at that moment (15, not the default 10).
      const [{ minutes }] = await query(
        `select extract(epoch from (expires_at - created_at)) / 60 as minutes from orders where id = $1`,
        [order.id],
      );
      // A few milliseconds more than 15: the ten minutes start when the order row is written.
      expect(Number(minutes)).toBeCloseTo(15, 1);
      // Stock is reserved by decrementing inStock.
      expect(await stockOf(sofa.id)).toBe(4);
      expect(await stockOf(bag.id)).toBe(17);
      // The coupon redemption is reserved.
      const redemptions = await query(
        'select status, customer_id from coupon_redemptions where order_id = $1',
        [order.id],
      );
      expect(redemptions).toEqual([{ status: 'reserved', customer_id: customer.id }]);
      // Only the hash of the private token is stored.
      expect(row.access_token_hash).toBe(sha256(accessToken));
      expect(JSON.stringify(row)).not.toContain(accessToken);

      const audit = await query(
        `select outcome, actor_type, target_type, metadata from audit_logs
          where action = 'order.created' and target_id = $1`,
        [order.id],
      );
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        outcome: 'success',
        actor_type: 'anonymous',
        target_type: 'order',
        metadata: { amountMinor: 88016, placedBy: 'guest', couponCode: code },
      });
      expect(JSON.stringify(audit)).not.toContain(accessToken);
    });

    it('keeps an order exactly as placed when prices, VAT and the product change later', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct({ priceList: { gbpMinor: 10000 } });
      const { order, accessToken } = await placed(customer, [
        { productId: product.id, quantity: 2 },
      ]);
      await query('update products set price_gbp_minor = 99999, name = $2 where id = $1', [
        product.id,
        'Renamed',
      ]);
      await settings.update('vatRates', { GB: 0, IE: 23 }, { type: 'system' });
      try {
        const reread = await http()
          .get(`/api/orders/${order.id}`)
          .set(ORDER_TOKEN_HEADER, accessToken)
          .expect(200);
        const again = orderSchema.parse(reread.body);
        expect(again).toMatchObject({
          vatRatePercent: 20,
          vatMinor: 4000,
          totalMinor: 24000,
          lines: [{ name: product.name, unitPriceMinor: 10000 }],
        });
      } finally {
        await settings.update('vatRates', { GB: 20, IE: 23 }, { type: 'system' });
      }
    });

    it('ignores any price the client sends', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct({ priceList: { gbpMinor: 10000 } });
      const items = [{ productId: product.id, quantity: 1 }];
      const quote = quoteSchema.parse((await quoteAs(customer, items).expect(200)).body);
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({
          email: customer.email,
          items: [{ ...items[0], unitPriceMinor: 1, totalMinor: 1 }],
          totalMinor: 1,
          discountMinor: 9999,
          vatRatePercent: 0,
          fingerprint: quote.fingerprint,
        })
        .expect(201);
      expect(response.body.order).toMatchObject({ totalMinor: 12000, vatRatePercent: 20 });
    });

    it('records a logged in customer as the actor and needs no email', async () => {
      const customer = await newCustomer('IE');
      const product = await newProduct();
      const cookie = await sessionCookie('customer', customer.id);
      const items = [{ productId: product.id, quantity: 1 }];
      const quote = quoteSchema.parse(
        (await http().post('/api/orders/quote').set('Cookie', cookie).send({ items }).expect(200))
          .body,
      );
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('Cookie', cookie)
        .send({ items, fingerprint: quote.fingerprint })
        .expect(201);
      expect(response.body.order).toMatchObject({ currency: 'EUR', email: customer.email });
      const [audit] = await query(
        `select actor_type, actor_id, metadata from audit_logs where action = 'order.created' and target_id = $1`,
        [response.body.order.id],
      );
      expect(audit).toMatchObject({
        actor_type: 'customer',
        actor_id: customer.id,
        metadata: { placedBy: 'customer' },
      });
    });

    it('stores the customer email on a session order, whatever email the body carries', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct();
      const cookie = await sessionCookie('customer', customer.id);
      const items = [{ productId: product.id, quantity: 1 }];
      const quote = quoteSchema.parse(
        (await http().post('/api/orders/quote').set('Cookie', cookie).send({ items }).expect(200))
          .body,
      );
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('Cookie', cookie)
        .send({ items, fingerprint: quote.fingerprint, email: 'someone.else@example.com' })
        .expect(201);
      expect(response.body.order.email).toBe(customer.email);
      const [row] = await query('select customer_email from orders where id = $1', [
        response.body.order.id,
      ]);
      expect(row.customer_email).toBe(customer.email);
    });

    it('needs an email for a guest, rejects an unknown one, and refuses an admin', async () => {
      const product = await newProduct();
      const items = [{ productId: product.id, quantity: 1 }];
      const fingerprint = 'a'.repeat(64);
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({ items, fingerprint })
        .expect(400);
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({ email: `nobody-${randomUUID()}@example.com`, items, fingerprint })
        .expect(404);
      const [admin] = await query('select id from admins limit 1');
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('Cookie', await sessionCookie('admin', admin.id))
        .send({ items, fingerprint })
        .expect(403);
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({ items })
        .expect(400);
    });

    it('returns 409 with the fresh quote when the price changed, and creates nothing', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct({ inStock: 5, priceList: { gbpMinor: 10000 } });
      const items = [{ productId: product.id, quantity: 1 }];
      const confirmed = quoteSchema.parse((await quoteAs(customer, items).expect(200)).body);

      await query('update products set price_gbp_minor = 11000 where id = $1', [product.id]);
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({ email: customer.email, items, fingerprint: confirmed.fingerprint })
        .expect(409);
      expect(problem(response).code).toBe('QUOTE_CHANGED');
      const fresh = quoteSchema.parse(response.body.quote);
      expect(fresh.totalMinor).toBe(13200);
      expect(fresh.fingerprint).not.toBe(confirmed.fingerprint);
      expect(
        await count('select count(*) n from orders where customer_id = $1', [customer.id]),
      ).toBe(0);
      expect(await stockOf(product.id)).toBe(5);

      // Confirming the fresh quote works.
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({ email: customer.email, items, fingerprint: fresh.fingerprint })
        .expect(201);
    });

    it('does not let a changed price plus a dropped coupon pass for the same total', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct({ priceList: { gbpMinor: 10000 } });
      const items = [{ productId: product.id, quantity: 1 }];
      const code = await newCoupon({ percent: 50, for: [customer] });
      const withCoupon = quoteSchema.parse((await quoteAs(customer, items, code).expect(200)).body);
      expect(withCoupon.totalMinor).toBe(6000);
      // The product now costs 5000, so the total without the coupon is also 6000.
      await query('update products set price_gbp_minor = 5000 where id = $1', [product.id]);
      const withoutCoupon = quoteSchema.parse((await quoteAs(customer, items).expect(200)).body);
      expect(withoutCoupon.totalMinor).toBe(6000);
      expect(withoutCoupon.fingerprint).not.toBe(withCoupon.fingerprint);
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({ email: customer.email, items, fingerprint: withCoupon.fingerprint })
        .expect(409);
      expect(problem(response).code).toBe('QUOTE_CHANGED');
    });

    it('rejects a missing or malformed fingerprint', async () => {
      const customer = await newCustomer();
      const product = await newProduct();
      const items = [{ productId: product.id, quantity: 1 }];
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({ email: customer.email, items })
        .expect(400);
      await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({ email: customer.email, items, fingerprint: 'short' })
        .expect(400);
    });

    it('rejects a product with no price in the currency with 422 naming it, reserving nothing', async () => {
      const customer = await newCustomer('IE');
      const fine = await newProduct({ inStock: 4 });
      const gbOnly = await newProduct({ priceList: { gbpMinor: 5000 } });
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({
          email: customer.email,
          items: [
            { productId: fine.id, quantity: 1 },
            { productId: gbOnly.id, quantity: 1 },
          ],
          fingerprint: 'b'.repeat(64),
        })
        .expect(422);
      expect(problem(response)).toMatchObject({ code: 'PRICE_UNAVAILABLE' });
      expect(response.body.detail).toContain(gbOnly.name);
      expect(await stockOf(fine.id)).toBe(4);
      expect(
        await count('select count(*) n from orders where customer_id = $1', [customer.id]),
      ).toBe(0);
    });

    it('refuses before writing anything when a later line is out of stock, and keeps the coupon', async () => {
      const customer = await newCustomer('GB');
      const plenty = await newProduct({ inStock: 10 });
      const scarce = await newProduct({ inStock: 1 });
      const code = await newCoupon({ max: 1, for: [customer] });
      const response = await http()
        .post('/api/orders')
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .set('X-Forwarded-For', freshIp())
        .send({
          email: customer.email,
          items: [
            { productId: plenty.id, quantity: 2 },
            { productId: scarce.id, quantity: 2 },
          ],
          couponCode: code,
          fingerprint: 'c'.repeat(64),
        })
        .expect(409);
      expect(problem(response).code).toBe('OUT_OF_STOCK');
      expect(response.body.productName).toBe(scarce.name);
      expect(await stockOf(plenty.id)).toBe(10);
      expect(await stockOf(scarce.id)).toBe(1);
      expect(
        await count(
          `select count(*) n from coupon_redemptions r join coupons c on c.id = r.coupon_id where c.code = $1`,
          [code],
        ),
      ).toBe(0);
      const items = [{ productId: plenty.id, quantity: 1 }];
      await placed(customer, items, code); // the coupon is still free
    });

    it('rolls back stock, order, lines and the coupon when a step after the reservation fails', async () => {
      const customer = await newCustomer('GB');
      const first = await newProduct({ inStock: 10 });
      const second = await newProduct({ inStock: 4 });
      const code = await newCoupon({ max: 1, for: [customer] });
      const items = [
        { productId: first.id, quantity: 2 },
        { productId: second.id, quantity: 3 },
      ];
      const quote = quoteSchema.parse((await quoteAs(customer, items, code).expect(200)).body);
      // The redemption is the last write of the transaction: stock, order and lines are already in.
      const [coupon] = await query('select id from coupons where code = $1', [code]);
      await query(
        `create function fail_redemption() returns trigger language plpgsql
         as $$ begin raise exception 'redemption write failed on purpose'; end $$`,
      );
      await query(
        `create trigger fail_redemption before insert on coupon_redemptions
         for each row when (new.coupon_id = '${coupon.id}') execute function fail_redemption()`,
      );
      try {
        await http()
          .post('/api/orders')
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .set('X-Forwarded-For', freshIp())
          .send({
            email: customer.email,
            items,
            couponCode: code,
            fingerprint: quote.fingerprint,
          })
          .expect(500);
      } finally {
        await query('drop trigger fail_redemption on coupon_redemptions');
        await query('drop function fail_redemption()');
      }
      expect(await stockOf(first.id)).toBe(10);
      expect(await stockOf(second.id)).toBe(4);
      expect(
        await count('select count(*) n from orders where customer_id = $1', [customer.id]),
      ).toBe(0);
      expect(
        await count(`select count(*) n from order_lines where product_id = any($1)`, [
          [first.id, second.id],
        ]),
      ).toBe(0);
      // Nothing was left half done: the same cart and coupon place fine afterwards.
      await placed(customer, items, code);
      expect(await stockOf(first.id)).toBe(8);
      expect(await stockOf(second.id)).toBe(1);
    });
  });

  describe('idempotent placement', () => {
    const post = (customer: Customer, body: object, key?: string) =>
      http()
        .post('/api/orders')
        .set('X-Forwarded-For', freshIp())
        .set(IDEMPOTENCY_KEY_HEADER, key ?? randomUUID())
        .send({ email: customer.email, ...body });

    const ordersOf = (customer: Customer) =>
      count('select count(*) n from orders where customer_id = $1', [customer.id]);

    /** A quote for one unit of a fresh product, ready to place. */
    const cart = async (customer: Customer, inStock = 10) => {
      const product = await newProduct({ inStock });
      const items = [{ productId: product.id, quantity: 1 }];
      const quote = quoteSchema.parse((await quoteAs(customer, items).expect(200)).body);
      return { product, items, fingerprint: quote.fingerprint };
    };

    it('needs a valid key: 400 without one, 400 for a malformed one', async () => {
      const customer = await newCustomer();
      const { items, fingerprint } = await cart(customer);
      const response = await http()
        .post('/api/orders')
        .set('X-Forwarded-For', freshIp())
        .send({ email: customer.email, items, fingerprint })
        .expect(400);
      expect(problem(response).code).toBe('IDEMPOTENCY_KEY_REQUIRED');
      const invalid = await post(customer, { items, fingerprint }, 'short').expect(400);
      expect(problem(invalid).code).toBe('IDEMPOTENCY_KEY_INVALID');
      expect(await ordersOf(customer)).toBe(0);
    });

    it('a retry with the same key answers the same order, creates no second one and holds the stock once', async () => {
      const customer = await newCustomer();
      const { product, items, fingerprint } = await cart(customer);
      const key = randomUUID();
      const first = await post(customer, { items, fingerprint }, key).expect(201);
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      const retry = await post(customer, { items, fingerprint }, key).expect(201);
      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(retry.body.order.id).toBe(first.body.order.id);
      expect(await ordersOf(customer)).toBe(1);
      expect(await stockOf(product.id)).toBe(9);
      expect(
        await count(
          `select count(*) n from audit_logs where action = 'order.created' and target_id = $1`,
          [first.body.order.id],
        ),
      ).toBe(1);
    });

    it('the replay gets a working private token and the stored order never holds one in clear', async () => {
      const customer = await newCustomer();
      const { items, fingerprint } = await cart(customer);
      const key = randomUUID();
      const first = placeOrderResponseSchema.parse(
        (await post(customer, { items, fingerprint }, key).expect(201)).body,
      );
      const retry = placeOrderResponseSchema.parse(
        (await post(customer, { items, fingerprint }, key).expect(201)).body,
      );
      expect(retry.accessToken).not.toBe(first.accessToken);
      await http()
        .get(`/api/orders/${retry.order.id}`)
        .set(ORDER_TOKEN_HEADER, retry.accessToken)
        .expect(200);
      await http()
        .get(`/api/orders/${retry.order.id}`)
        .set(ORDER_TOKEN_HEADER, first.accessToken)
        .expect(404);
      const stored = await query(
        'select response_body::text b from idempotency_keys where key = $1',
        [key],
      );
      expect(stored[0].b).not.toContain(first.accessToken);
      expect(stored[0].b).not.toContain(retry.accessToken);
    });

    it('the same key with another cart is refused with 422', async () => {
      const customer = await newCustomer();
      const first = await cart(customer);
      const second = await cart(customer);
      const key = randomUUID();
      await post(customer, { items: first.items, fingerprint: first.fingerprint }, key).expect(201);
      const reused = await post(
        customer,
        { items: second.items, fingerprint: second.fingerprint },
        key,
      ).expect(422);
      expect(problem(reused).code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await ordersOf(customer)).toBe(1);
    });

    it('two parallel requests with one key create one order, the other answers 409 or the replay', async () => {
      const customer = await newCustomer();
      const { product, items, fingerprint } = await cart(customer);
      const key = randomUUID();
      const responses = await Promise.all([
        post(customer, { items, fingerprint }, key),
        post(customer, { items, fingerprint }, key),
      ]);
      const statuses = responses.map((response) => response.status).sort();
      expect(statuses[0]).toBe(201);
      expect([201, 409]).toContain(statuses[1]);
      expect(await ordersOf(customer)).toBe(1);
      expect(await stockOf(product.id)).toBe(9);
    });

    it('a refused placement frees the key: the same key can be used again after the cart is fixed', async () => {
      const customer = await newCustomer();
      const { items } = await cart(customer);
      const key = randomUUID();
      await post(customer, { items, fingerprint: 'f'.repeat(64) }, key).expect(409);
      // A refusal rolled back, so it stored nothing: the key was freed and a repeat runs again.
      await post(customer, { items, fingerprint: 'f'.repeat(64) }, key).expect(409);
      expect(await ordersOf(customer)).toBe(0);
      expect(await count('select count(*) n from idempotency_keys where key = $1', [key])).toBe(0);
    });

    it('re-runs a placement that never finished once its lease is over', async () => {
      const customer = await newCustomer();
      const { items, fingerprint } = await cart(customer);
      const key = randomUUID();
      // A first request that died after its claim: in progress, lease already over.
      const body = { email: customer.email, items, fingerprint };
      await query(
        `insert into idempotency_keys (endpoint, resource_id, key, request_hash, status, lease_token, locked_until, expires_at)
         values ('orders.place', $1, $2, $3, 'in_progress', gen_random_uuid(), now() - interval '1 minute', now() + interval '1 day')`,
        [customer.id, key, requestHash(body)],
      );
      await post(customer, { items, fingerprint }, key).expect(201);
      expect(await ordersOf(customer)).toBe(1);
    });

    it('the same key from two customers is two separate placements', async () => {
      const first = await newCustomer();
      const second = await newCustomer();
      const key = randomUUID();
      const a = await cart(first);
      const b = await cart(second);
      await post(first, { items: a.items, fingerprint: a.fingerprint }, key).expect(201);
      await post(second, { items: b.items, fingerprint: b.fingerprint }, key).expect(201);
      expect(await ordersOf(first)).toBe(1);
      expect(await ordersOf(second)).toBe(1);
    });
  });

  describe('concurrency', () => {
    /** Quotes for every customer first, then fires all the place requests at the same moment. */
    const raceToPlace = async (customerList: Customer[], items: Item[], couponCode?: string) => {
      const prepared = await Promise.all(
        customerList.map(async (customer) => ({
          customer,
          quote: quoteSchema.parse((await quoteAs(customer, items, couponCode).expect(200)).body),
        })),
      );
      return Promise.all(
        prepared.map(({ customer, quote }) =>
          http()
            .post('/api/orders')
            .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
            .set('X-Forwarded-For', freshIp())
            .send({
              email: customer.email,
              items,
              fingerprint: quote.fingerprint,
              ...(couponCode ? { couponCode } : {}),
            }),
        ),
      );
    };

    it('two parallel orders for the last unit: exactly one succeeds, the other gets 409 naming the product', async () => {
      for (let round = 0; round < 3; round += 1) {
        const product = await newProduct({ inStock: 1 });
        const buyers = [await newCustomer(), await newCustomer()];
        const responses = await raceToPlace(buyers, [{ productId: product.id, quantity: 1 }]);

        expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
        const loser = responses.find((r) => r.status === 409)!;
        expect(problem(loser)).toMatchObject({ code: 'OUT_OF_STOCK' });
        expect(loser.body.detail).toContain(product.name);
        expect(loser.body.productName).toBe(product.name);
        expect(await stockOf(product.id)).toBe(0);
        expect(
          await count(`select count(*) n from order_lines where product_id = $1`, [product.id]),
        ).toBe(1);
      }
    });

    it('many parallel orders for a few units: exactly that many succeed and stock ends at zero', async () => {
      const product = await newProduct({ inStock: 3 });
      const buyers = await Promise.all(Array.from({ length: 8 }, () => newCustomer()));
      const responses = await raceToPlace(buyers, [{ productId: product.id, quantity: 1 }]);
      expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(5);
      expect(await stockOf(product.id)).toBe(0);
    });

    it('with allowSellingWhenOutOfStock both succeed and stock goes negative', async () => {
      const product = await newProduct({ inStock: 1, allowSellingWhenOutOfStock: true });
      const buyers = [await newCustomer(), await newCustomer()];
      const responses = await raceToPlace(buyers, [{ productId: product.id, quantity: 1 }]);
      expect(responses.map((r) => r.status)).toEqual([201, 201]);
      expect(await stockOf(product.id)).toBe(-1);
    });

    it('two parallel orders using the last redemption of a coupon: exactly one gets the discount', async () => {
      for (let round = 0; round < 3; round += 1) {
        const product = await newProduct({ inStock: 50 });
        const buyers = [await newCustomer(), await newCustomer()];
        const code = await newCoupon({ percent: 10, max: 1, for: buyers });
        const responses = await raceToPlace(buyers, [{ productId: product.id, quantity: 1 }], code);

        expect(responses.map((r) => r.status).sort()).toEqual([201, 422]);
        const loser = responses.find((r) => r.status === 422)!;
        expect(problem(loser).code).toBe('COUPON_EXHAUSTED');
        const winner = responses.find((r) => r.status === 201)!;
        expect(winner.body.order.discountMinor).toBe(1000);
        expect(
          await count(
            `select count(*) n from coupon_redemptions r join coupons c on c.id = r.coupon_id
              where c.code = $1`,
            [code],
          ),
        ).toBe(1);
        // The loser reserved nothing.
        expect(await stockOf(product.id)).toBe(49);
      }
    });

    it('carts that list the same products in opposite orders never deadlock', async () => {
      const first = await newProduct({ inStock: 100 });
      const second = await newProduct({ inStock: 100 });
      const buyers = await Promise.all(Array.from({ length: 10 }, () => newCustomer()));
      const forward = [
        { productId: first.id, quantity: 1 },
        { productId: second.id, quantity: 1 },
      ];
      const backward = [...forward].reverse();
      const responses = (
        await Promise.all(
          buyers.map((customer, index) =>
            raceToPlace([customer], index % 2 === 0 ? forward : backward),
          ),
        )
      ).flat();
      expect(responses.map((r) => r.status)).toEqual(buyers.map(() => 201));
      expect(await stockOf(first.id)).toBe(90);
      expect(await stockOf(second.id)).toBe(90);
    });

    it('locks products in ascending ID order whatever the order of the cart', async () => {
      const a = await newProduct({ inStock: 100 });
      const b = await newProduct({ inStock: 100 });
      const [low, high] = a.id < b.id ? [a, b] : [b, a];
      // Hold the lower product's lock from outside; an order for both must wait on it, then finish.
      const holder = await database.pool.connect();
      try {
        await holder.query('begin');
        await holder.query('select id from products where id = $1 for update', [low.id]);
        const buyer = await newCustomer();
        const items = [
          { productId: high.id, quantity: 1 },
          { productId: low.id, quantity: 1 },
        ];
        const quote = quoteSchema.parse((await quoteAs(buyer, items).expect(200)).body);
        const pending = http()
          .post('/api/orders')
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .set('X-Forwarded-For', freshIp())
          .send({ email: buyer.email, items, fingerprint: quote.fingerprint })
          .then((response) => response);
        await new Promise((resolve) => setTimeout(resolve, 400));
        // The order took no lock on the higher product yet: it is still waiting for the lower one.
        const highLocked = await query(
          `select id from products where id = $1 for update skip locked`,
          [high.id],
        );
        expect(highLocked).toHaveLength(1);
        await holder.query('commit');
        expect((await pending).status).toBe(201);
      } finally {
        holder.release();
      }
    });
  });

  describe('the coupon row lock', () => {
    /** Holds the coupon row locked from outside, then tries to place an order with the coupon. */
    const placeWhileCouponIsLocked = async (max: number | null) => {
      const product = await newProduct({ inStock: 20 });
      const buyer = await newCustomer();
      const code = await newCoupon({ percent: 10, max, for: [buyer] });
      const items = [{ productId: product.id, quantity: 1 }];
      const quote = quoteSchema.parse((await quoteAs(buyer, items, code).expect(200)).body);
      const holder = await database.pool.connect();
      try {
        await holder.query('begin');
        // NO KEY UPDATE blocks the order's FOR UPDATE but not the key share a foreign key takes.
        await holder.query('select id from coupons where code = $1 for no key update', [code]);
        let finished = false;
        const pending = http()
          .post('/api/orders')
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .set('X-Forwarded-For', freshIp())
          .send({ email: buyer.email, items, fingerprint: quote.fingerprint, couponCode: code })
          .then((response) => {
            finished = true;
            return response;
          });
        await new Promise((resolve) => setTimeout(resolve, 600));
        const finishedWhileLocked = finished;
        await holder.query('commit');
        return { finishedWhileLocked, response: await pending };
      } finally {
        holder.release();
      }
    };

    it('does not lock the row of a coupon with no redemption limit: checkouts do not queue on it', async () => {
      const { finishedWhileLocked, response } = await placeWhileCouponIsLocked(null);
      expect(finishedWhileLocked).toBe(true);
      expect(response.status).toBe(201);
    });

    it('locks the row of a coupon with a redemption limit, so its count stays true', async () => {
      const { finishedWhileLocked, response } = await placeWhileCouponIsLocked(5);
      expect(finishedWhileLocked).toBe(false);
      expect(response.status).toBe(201);
    });
  });

  describe('the order page', () => {
    const open = (orderId: string, token?: string, cookie?: string) => {
      const req = http().get(`/api/orders/${orderId}`);
      if (token) req.set(ORDER_TOKEN_HEADER, token);
      if (cookie) req.set('Cookie', cookie);
      return req;
    };

    it('opens with the private token and shows lines, discount, VAT, total, status and server time', async () => {
      const customer = await newCustomer('GB');
      const product = await newProduct();
      const { order, accessToken } = await placed(customer, [
        { productId: product.id, quantity: 2 },
      ]);
      const response = await open(order.id, accessToken).expect(200);
      const body = orderSchema.parse(response.body);
      expect(body).toMatchObject({
        id: order.id,
        status: 'pending',
        totalMinor: 24000,
        vatMinor: 4000,
        discountMinor: 0,
        lines: [{ name: product.name, quantity: 2, totalMinor: 24000 }],
      });
      expect(Math.abs(Date.parse(body.serverTime) - Date.now())).toBeLessThan(5000);
      expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.parse(body.serverTime));
      expect(response.headers['cache-control']).toContain('no-store');
    });

    it("answers 404 for a missing, wrong or another order's token, and a token in the query", async () => {
      const customer = await newCustomer();
      const product = await newProduct();
      const first = await placed(customer, [{ productId: product.id, quantity: 1 }]);
      const second = await placed(customer, [{ productId: product.id, quantity: 1 }]);
      await open(first.order.id).expect(404);
      await open(first.order.id, 'wrong-token').expect(404);
      await open(first.order.id, second.accessToken).expect(404);
      await http().get(`/api/orders/${first.order.id}?token=${first.accessToken}`).expect(404);
      await open('not-a-uuid', first.accessToken).expect(404);
      await open(randomUUID(), first.accessToken).expect(404);
      await open(first.order.id, first.accessToken).expect(200);
    });

    it('opens for the owner with their session, and for nobody else', async () => {
      const owner = await newCustomer();
      const stranger = await newCustomer();
      const product = await newProduct();
      const { order } = await placed(owner, [{ productId: product.id, quantity: 1 }]);
      await open(order.id, undefined, await sessionCookie('customer', owner.id)).expect(200);
      await open(order.id, undefined, await sessionCookie('customer', stranger.id)).expect(404);
      const [admin] = await query('select id from admins limit 1');
      await open(order.id, undefined, await sessionCookie('admin', admin.id)).expect(404);
    });

    it('pages "My orders" by cursor: the next page holds the older ones, and a bad limit or cursor is 400', async () => {
      const mine = await newCustomer();
      const product = await newProduct({ inStock: 200 });
      const items = [{ productId: product.id, quantity: 1 }];
      const ids: string[] = [];
      for (let n = 0; n < 52; n += 1) ids.push((await placed(mine, items)).order.id);
      const cookie = await sessionCookie('customer', mine.id);

      const first = await http().get('/api/orders?limit=50').set('Cookie', cookie).expect(200);
      expect(first.body.items).toHaveLength(50);
      expect(first.body.prevCursor).toBeNull();
      expect(first.body.items[0].id).toBe(ids[51]);
      const second = await http()
        .get(`/api/orders?limit=50&cursor=${first.body.nextCursor}`)
        .set('Cookie', cookie)
        .expect(200);
      expect(second.body.items.map((o: { id: string }) => o.id)).toEqual([ids[1], ids[0]]);
      expect(second.body.nextCursor).toBeNull();
      const back = await http()
        .get(`/api/orders?limit=50&cursor=${second.body.prevCursor}`)
        .set('Cookie', cookie)
        .expect(200);
      expect(back.body.items.map((o: { id: string }) => o.id)).toEqual(
        first.body.items.map((o: { id: string }) => o.id),
      );
      // The default is 20 a page.
      expect(
        (await http().get('/api/orders').set('Cookie', cookie).expect(200)).body.items,
      ).toHaveLength(20);
      for (const bad of ['limit=0', 'limit=x', 'limit=101', 'cursor=garbage']) {
        await http().get(`/api/orders?${bad}`).set('Cookie', cookie).expect(400);
      }
    });

    it('searches "My orders" by order number or product name, only among the customer\'s own', async () => {
      const mine = await newCustomer();
      const other = await newCustomer();
      const lamp = await newProduct({ name: `Zeta lamp ${randomUUID()}`, inStock: 50 });
      const desk = await newProduct({ name: `Zeta desk ${randomUUID()}`, inStock: 50 });
      const first = await placed(mine, [{ productId: lamp.id, quantity: 1 }]);
      const second = await placed(mine, [{ productId: desk.id, quantity: 1 }]);
      const third = await placed(mine, [{ productId: lamp.id, quantity: 2 }]);
      const theirs = await placed(other, [{ productId: lamp.id, quantity: 1 }]);
      const cookie = await sessionCookie('customer', mine.id);
      const ids = async (search: string, extra = '') =>
        (
          await http()
            .get(`/api/orders?search=${encodeURIComponent(search)}${extra}`)
            .set('Cookie', cookie)
            .expect(200)
        ).body.items.map((o: { id: string }) => o.id);

      expect(await ids(lamp.name.slice(0, 12))).toEqual([third.order.id, first.order.id]);
      expect(await ids('zeta DESK')).toEqual([second.order.id]);
      expect(await ids(second.order.id.slice(0, 8).toUpperCase())).toEqual([second.order.id]);
      expect(await ids(first.order.id.slice(0, 5))).toContain(first.order.id);
      expect(await ids(theirs.order.id.slice(0, 8))).toEqual([]);
      expect(await ids('no such thing')).toEqual([]);
      // A search that is only spaces, or an empty one, is no search; wildcards are plain text.
      expect(await ids('   ')).toHaveLength(3);
      expect(await ids('%')).toEqual([]);
    });

    it('pages a search by cursor and refuses a cursor made for another search with 400 INVALID_CURSOR', async () => {
      const mine = await newCustomer();
      const product = await newProduct({ name: `Pager lamp ${randomUUID()}`, inStock: 50 });
      const other = await newProduct({ name: `Pager desk ${randomUUID()}`, inStock: 50 });
      const ids: string[] = [];
      for (let n = 0; n < 5; n += 1) {
        ids.push((await placed(mine, [{ productId: product.id, quantity: 1 }])).order.id);
      }
      await placed(mine, [{ productId: other.id, quantity: 1 }]);
      const cookie = await sessionCookie('customer', mine.id);
      const search = encodeURIComponent('Pager lamp');

      const page = await http()
        .get(`/api/orders?search=${search}&limit=2`)
        .set('Cookie', cookie)
        .expect(200);
      expect(page.body.items.map((o: { id: string }) => o.id)).toEqual([ids[4], ids[3]]);
      const next = await http()
        .get(`/api/orders?search=${search}&limit=2&cursor=${page.body.nextCursor}`)
        .set('Cookie', cookie)
        .expect(200);
      expect(next.body.items.map((o: { id: string }) => o.id)).toEqual([ids[2], ids[1]]);

      const foreign = [
        `search=${encodeURIComponent('Pager desk')}`,
        'search=',
        `search=${search}x`,
      ];
      for (const variant of foreign) {
        const refused = await http()
          .get(`/api/orders?${variant}&limit=2&cursor=${page.body.nextCursor}`)
          .set('Cookie', cookie)
          .expect(400);
        expect(problem(refused).code).toBe('INVALID_CURSOR');
      }
      const unfiltered = await http()
        .get(`/api/orders?limit=2&cursor=${page.body.nextCursor}`)
        .set('Cookie', cookie)
        .expect(400);
      expect(problem(unfiltered).code).toBe('INVALID_CURSOR');
      await http()
        .get(`/api/orders?search=${'x'.repeat(101)}`)
        .set('Cookie', cookie)
        .expect(400);
    });

    it('lists "My orders" newest first with status, only the customer\'s own', async () => {
      const mine = await newCustomer();
      const other = await newCustomer();
      const product = await newProduct({ inStock: 50 });
      const items = [{ productId: product.id, quantity: 1 }];
      const first = await placed(mine, items);
      const second = await placed(mine, [{ productId: product.id, quantity: 3 }]);
      const theirs = await placed(other, items);

      const cookie = await sessionCookie('customer', mine.id);
      const response = await http().get('/api/orders').set('Cookie', cookie).expect(200);
      expect(response.body.nextCursor).toBeNull();
      expect(response.body.items.map((o: { id: string }) => o.id)).toEqual([
        second.order.id,
        first.order.id,
      ]);
      expect(response.body.items[0]).toMatchObject({
        status: 'pending',
        currency: 'GBP',
        itemCount: 3,
        totalMinor: 36000,
      });
      expect(JSON.stringify(response.body)).not.toContain(theirs.order.id);

      // Another customer's order is a 404 by ID, even with a real session.
      await open(theirs.order.id, undefined, cookie).expect(404);
    });

    it('needs a customer session for the list', async () => {
      await http().get('/api/orders').expect(401);
      const [admin] = await query('select id from admins limit 1');
      await http()
        .get('/api/orders')
        .set('Cookie', await sessionCookie('admin', admin.id))
        .expect(403);
    });
  });

  describe('money stays integer in the database', () => {
    it('stores integer amounts that satisfy the order identities', async () => {
      const rows = await query(
        `select count(*)::int n,
                count(*) filter (where net_minor = subtotal_minor - discount_minor
                                   and total_minor = net_minor + vat_minor)::int ok
           from orders`,
      );
      expect(rows[0].n).toBeGreaterThan(0);
      expect(rows[0].ok).toBe(rows[0].n);
      const lines = await query(
        `select count(*)::int n, count(*) filter (where subtotal_minor = unit_price_minor * quantity)::int ok
           from order_lines`,
      );
      expect(lines[0].ok).toBe(lines[0].n);
    });
  });
});
