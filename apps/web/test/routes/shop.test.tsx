import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_SUSPENDED_MESSAGE,
  type Order,
  type OrderListResponse,
} from '@fena-test-task/shared';
import { cancelConfirm, chooseOption, openConfirm } from '../helpers/controls';
import {
  CUSTOMER,
  expectSupportLink,
  mockApi,
  ok,
  problem,
  type FakeResponse,
  renderAt,
} from '../helpers/api';
import { LAMP, MONITOR, TABLE, productListOf, putInCart, quoteOf } from '../helpers/shop-fixtures';

const ORDER_ID = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';

const orderOf = (overrides: Partial<Order> = {}): Order => ({
  id: ORDER_ID,
  status: 'pending',
  email: 'seed-customer-gb@example.com',
  currency: 'GBP',
  country: 'GB',
  vatRatePercent: 20,
  coupon: { code: 'WELCOME10', discountPercentage: 10, category: null },
  lines: [
    {
      productId: TABLE,
      name: 'Oak Coffee Table',
      category: 'furniture',
      icon: null,
      unitPriceMinor: 12900,
      quantity: 2,
      subtotalMinor: 25800,
      discountMinor: 2580,
      netMinor: 23220,
      vatMinor: 4644,
      totalMinor: 27864,
    },
  ],
  subtotalMinor: 25800,
  discountMinor: 2580,
  netMinor: 23220,
  vatMinor: 4644,
  totalMinor: 27864,
  createdAt: '2026-12-04T10:00:00.000Z',
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
  serverTime: new Date().toISOString(),
  ...overrides,
});

const confirmRemoval = async () =>
  within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' });

describe('the products page', () => {
  it('lists every product with its VAT inclusive price, stock badge and category', async () => {
    mockApi({ routes: { 'GET /products?country=GB': ok(productListOf()) } });
    renderAt('/');

    const table = (await screen.findByRole('heading', { name: 'Oak Coffee Table' })).closest(
      'article',
    )!;
    expect(within(table).getByText('£154.80')).toBeInTheDocument();
    expect(within(table).getByText('incl. 20% VAT')).toBeInTheDocument();
    expect(within(table).getByText('In stock')).toBeInTheDocument();
    expect(within(table).getByText('Furniture product')).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: /Add to cart/ })).toBeEnabled();

    const lamp = screen.getByRole('heading', { name: 'Last One Floor Lamp' }).closest('article')!;
    expect(within(lamp).getByText('Only 1 left')).toBeInTheDocument();
    expect(
      screen.getByText('Prices are in GBP and include 20% VAT for United Kingdom.'),
    ).toBeInTheDocument();
  });

  it('marks a product with no price and a sold out one unavailable, and cannot add them', async () => {
    mockApi({ routes: { 'GET /products?country=GB': ok(productListOf()) } });
    renderAt('/');

    const desk = (await screen.findByRole('heading', { name: 'Dublin Writing Desk' })).closest(
      'article',
    )!;
    expect(within(desk).getByText('Not sold in this currency')).toBeInTheDocument();
    expect(within(desk).getByRole('button', { name: /Unavailable/ })).toBeDisabled();

    const monitor = screen
      .getByRole('heading', { name: 'Limited Edition Monitor' })
      .closest('article')!;
    expect(within(monitor).getByText('Out of stock')).toBeInTheDocument();
    expect(within(monitor).getByRole('button', { name: /Unavailable/ })).toBeDisabled();
  });

  it('adds to the cart, shows the count in the header and keeps the cart after a reload', async () => {
    mockApi({ routes: { 'GET /products?country=GB': ok(productListOf()) } });
    renderAt('/');
    const add = await screen.findByRole('button', { name: /Add to cart: Oak Coffee Table/ });
    fireEvent.click(add);
    fireEvent.click(add);

    expect(await screen.findByLabelText('Cart, 2 items')).toBeInTheDocument();
    expect(screen.getByText('2 in cart')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('fena-test-task.cart.v1') ?? '[]')).toEqual([
      { productId: TABLE, quantity: 2 },
    ]);

    // A reload: a brand new app reading the same storage.
    document.body.innerHTML = '';
    mockApi({ routes: { 'GET /products?country=GB': ok(productListOf()) } });
    renderAt('/');
    expect(await screen.findByLabelText('Cart, 2 items')).toBeInTheDocument();
  });

  it('lets a guest pick Ireland, shows euro prices and remembers it across a reload', async () => {
    const requests = mockApi({
      routes: {
        'GET /products?country=GB': ok(productListOf('GB')),
        'GET /products?country=IE': ok(productListOf('IE')),
      },
    });
    renderAt('/');
    const picker = await screen.findByRole('button', {
      name: 'Region: United Kingdom, GBP. Change region',
    });
    fireEvent.keyDown(picker, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitemradio', { name: /Ireland/ }));

    expect(
      await screen.findByText('Prices are in EUR and include 23% VAT for Ireland.'),
    ).toBeInTheDocument();
    expect(requests.some((r) => r.path === '/products?country=IE')).toBe(true);
    expect(localStorage.getItem('fena-test-task.region')).toBe('"IE"');

    document.body.innerHTML = '';
    mockApi({ routes: { 'GET /products?country=IE': ok(productListOf('IE')) } });
    renderAt('/');
    expect(
      await screen.findByRole('button', { name: 'Region: Ireland, EUR. Change region' }),
    ).toBeInTheDocument();
  });

  it('shows a logged in customer their own region and offers no picker', async () => {
    const irish = { ...CUSTOMER, deliveryCountry: 'IE' as const, orderCurrency: 'EUR' as const };
    const requests = mockApi({
      user: irish,
      routes: { 'GET /products?country=IE': ok(productListOf('IE')) },
    });
    // Even with GB chosen as a guest, the customer's own country wins.
    localStorage.setItem('fena-test-task.region', '"GB"');
    renderAt('/');
    expect(
      await screen.findByText('Prices are in EUR and include 23% VAT for Ireland.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Change region/ })).not.toBeInTheDocument();
    expect(requests.some((r) => r.path === '/products?country=GB')).toBe(false);
  });
});

describe('the cart page', () => {
  const cartRoutes = (quantity = 2) => ({
    'GET /products?country=GB': ok(productListOf()),
    'POST /orders/quote': (request: { body: unknown }) => {
      const body = request.body as { items: { quantity: number }[] };
      return ok(quoteOf(body.items[0]?.quantity ?? quantity));
    },
  });

  it('shows an empty state with a way back to the products', async () => {
    mockApi();
    renderAt('/cart');
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse products' })).toHaveAttribute('href', '/');
  });

  it('shows the lines with the server worked out totals and prices a guest by country', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({ routes: cartRoutes() });
    renderAt('/cart');

    expect(await screen.findByText('£154.80 each, incl. VAT')).toBeInTheDocument();
    expect(
      await screen.findByText('£309.60', { selector: '[aria-label="Line total"]' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('£51.60')).toBeInTheDocument(); // VAT of the summary
    expect(requests.find((r) => r.path === '/orders/quote')?.body).toEqual({
      country: 'GB',
      items: [{ productId: TABLE, quantity: 2 }],
    });
    expect(screen.getByRole('link', { name: /Go to checkout/ })).toHaveAttribute(
      'href',
      '/checkout',
    );
  });

  it('changes the quantity within the limit and removes a line, keeping the cart in storage', async () => {
    putInCart({ productId: TABLE, quantity: 2 }, { productId: LAMP, quantity: 1 });
    mockApi({ routes: cartRoutes() });
    renderAt('/cart');

    fireEvent.click(
      await screen.findByRole('button', { name: 'Increase quantity of Oak Coffee Table' }),
    );
    expect(JSON.parse(localStorage.getItem('fena-test-task.cart.v1') ?? '[]')[0]).toEqual({
      productId: TABLE,
      quantity: 3,
    });

    // The lamp has one in stock, so its quantity cannot go above 1.
    expect(
      screen.getByRole('button', { name: 'Increase quantity of Last One Floor Lamp' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Decrease quantity of Last One Floor Lamp' }),
    ).toBeDisabled();

    // Typing a number commits on blur, and is clamped to the units in stock (25).
    const field = screen.getByRole('textbox', { name: 'Quantity of Oak Coffee Table' });
    fireEvent.change(field, { target: { value: '500' } });
    fireEvent.blur(field);
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('fena-test-task.cart.v1') ?? '[]')[0].quantity).toBe(
        25,
      ),
    );

    const remove = screen.getByRole('button', { name: 'Remove Last One Floor Lamp from the cart' });
    const ask = () =>
      openConfirm(remove, 'Remove Last One Floor Lamp from the cart?', 'Keep it', 'Remove');
    await cancelConfirm(await ask(), 'Keep it');
    expect(JSON.parse(localStorage.getItem('fena-test-task.cart.v1') ?? '[]')).toHaveLength(2);
    await ask();
    fireEvent.click(await confirmRemoval());
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('fena-test-task.cart.v1') ?? '[]')).toEqual([
        { productId: TABLE, quantity: 25 },
      ]),
    );
  });

  it('says the neutral text and links the support address when the quote is refused for a suspended account', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    mockApi({
      user: CUSTOMER,
      routes: {
        ...cartRoutes(),
        'POST /orders/quote': problem(403, 'ACCOUNT_SUSPENDED', 'Suspended.'),
      },
    });
    renderAt('/cart');
    const alert = (await screen.findByText(ACCOUNT_SUSPENDED_MESSAGE)).closest('[role="alert"]');
    expect(alert).not.toBeNull();
    await expectSupportLink(alert as HTMLElement);
  });

  it('flags a product that can no longer be bought and blocks checkout until it is removed', async () => {
    putInCart({ productId: TABLE, quantity: 1 }, { productId: MONITOR, quantity: 1 });
    mockApi({ routes: cartRoutes() });
    renderAt('/cart');

    expect(await screen.findByText('Out of stock. Remove it to continue.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to checkout' })).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Limited Edition Monitor from the cart' }),
    );
    fireEvent.click(await confirmRemoval());
    expect(await screen.findByRole('link', { name: /Go to checkout/ })).toBeInTheDocument();
  });
});

describe('checkout', () => {
  const guestRoutes = (
    extra: Record<string, FakeResponse | ((r: never) => FakeResponse)> = {},
  ) => ({
    'POST /checkout/customer': ok({ orderCurrency: 'GBP', deliveryCountry: 'GB' }),
    'POST /orders/quote': ok(quoteOf(2)),
    ...extra,
  });

  const enterEmail = async (email = 'seed-customer-gb@example.com') => {
    fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: email } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  };

  it('asks a guest for an email first and prices nothing until it is known', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({ routes: guestRoutes() });
    renderAt('/checkout');

    expect(await screen.findByLabelText('Email address')).toBeInTheDocument();
    expect(
      screen.getByText(/Your prices appear here once we know your account/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
    expect(requests.some((r) => r.path === '/orders/quote')).toBe(false);
  });

  it('tells the shopper the real time to pay, from the public configuration', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    mockApi({ routes: guestRoutes() });
    renderAt('/checkout');
    expect(
      await screen.findByText(/You have 10 minutes to pay after placing the order/),
    ).toBeInTheDocument();
  });

  it('says plainly when no account has this email', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    mockApi({
      routes: {
        'POST /checkout/customer': problem(
          404,
          'CUSTOMER_NOT_FOUND',
          'No account found for this email. Use the email registered with your account.',
        ),
      },
    });
    renderAt('/checkout');
    await enterEmail('nobody@example.com');
    expect(
      await screen.findByText(
        'No account found for this email. Use the email registered with your account.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
    // The server text already says to use the registered address, so the hint does not repeat it.
    expect(screen.getAllByText(/Use the email registered with your account/)).toHaveLength(1);
    expect(screen.getByText('It decides your currency and VAT.')).toBeInTheDocument();
  });

  it('checks the email format in the browser and tells people when they are asking too often', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({
      routes: {
        'POST /checkout/customer': {
          ...problem(429, 'RATE_LIMITED', 'Too many checkout requests.'),
          headers: { 'Retry-After': '42' },
        },
      },
    });
    renderAt('/checkout');
    await enterEmail('not an email');
    expect(await screen.findByText(/Enter a valid email address/)).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/checkout/customer')).toHaveLength(0);

    await enterEmail('a@example.com');
    expect(
      await screen.findByText('Too many requests, try again in a moment.'),
    ).toBeInTheDocument();
  });

  it('shows every line, discount, VAT and the total for a found customer, from the server quote', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({ routes: guestRoutes() });
    renderAt('/checkout');
    await enterEmail();

    expect(await screen.findByText('Oak Coffee Table')).toBeInTheDocument();
    expect(screen.getByText(/2 × £129.00 excl. VAT/)).toBeInTheDocument();
    expect(screen.getByText('Subtotal')).toBeInTheDocument();
    expect(screen.getByText('VAT (20%)')).toBeInTheDocument();
    expect(screen.getByText('£309.60', { selector: 'dd' })).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/orders/quote').at(-1)?.body).toEqual({
      items: [{ productId: TABLE, quantity: 2 }],
      email: 'seed-customer-gb@example.com',
    });
  });

  it('says so and shows the re-quoted prices when the account differs from the region browsed', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    localStorage.setItem('fena-test-task.region', '"GB"');
    mockApi({
      routes: guestRoutes({
        'POST /checkout/customer': ok({ orderCurrency: 'EUR', deliveryCountry: 'IE' }),
        'POST /orders/quote': ok(
          quoteOf(2, { currency: 'EUR', country: 'IE', vatRatePercent: 23 }),
        ),
      }),
    });
    renderAt('/checkout');
    await enterEmail('seed-customer-ie@example.com');

    expect(await screen.findByText('These prices are for your account')).toBeInTheDocument();
    expect(
      screen.getByText(/Your account pays in EUR and is delivered to Ireland/),
    ).toBeInTheDocument();
    expect(await screen.findByText('VAT (23%)')).toBeInTheDocument();
    expect(screen.getAllByText(/€/).length).toBeGreaterThan(0);
  });

  it('says so when only the currency differs from the one browsed, the country is the same', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    localStorage.setItem('fena-test-task.region', '"GB"');
    mockApi({
      routes: guestRoutes({
        'POST /checkout/customer': ok({ orderCurrency: 'EUR', deliveryCountry: 'GB' }),
        'POST /orders/quote': ok(quoteOf(2, { currency: 'EUR', country: 'GB' })),
      }),
    });
    renderAt('/checkout');
    await enterEmail('gb-customer-paying-in-euro@example.com');

    expect(await screen.findByText('These prices are for your account')).toBeInTheDocument();
    expect(
      screen.getByText(/You were browsing prices in GBP for United Kingdom/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your account pays in EUR/)).toBeInTheDocument();
  });

  it('shows no account notice when the account matches the currency and country browsed', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    localStorage.setItem('fena-test-task.region', '"GB"');
    mockApi({ routes: guestRoutes() });
    renderAt('/checkout');
    await enterEmail();

    expect(await screen.findByText('VAT (20%)')).toBeInTheDocument();
    expect(screen.queryByText('These prices are for your account')).not.toBeInTheDocument();
  });

  it('refuses a coupon with the reason the server gives, and applies a good one', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({
      routes: guestRoutes({
        'POST /orders/quote': (request) => {
          const body = (request as { body: { couponCode?: string } }).body;
          if (body.couponCode === 'OLD25') {
            return problem(422, 'COUPON_EXPIRED', 'This coupon has expired.');
          }
          if (body.couponCode === 'WELCOME10') {
            return ok(
              quoteOf(2, {
                coupon: { code: 'WELCOME10', discountPercentage: 10, category: null },
                discountMinor: 2580,
                netMinor: 23220,
                vatMinor: 4644,
                totalMinor: 27864,
                fingerprint: 'c'.repeat(64),
              }),
            );
          }
          return ok(quoteOf(2));
        },
      }),
    });
    renderAt('/checkout');
    await enterEmail();

    const coupon = await screen.findByLabelText('Coupon code');
    fireEvent.change(coupon, { target: { value: 'OLD25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('This coupon has expired.')).toBeInTheDocument();
    expect(screen.getByLabelText('Coupon code')).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(screen.getByLabelText('Coupon code'), { target: { value: 'WELCOME10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Coupon WELCOME10 applied')).toBeInTheDocument();
    expect(await screen.findByText('Discount (WELCOME10, 10%)')).toBeInTheDocument();
    expect(screen.getByText('£278.64', { selector: 'dd' })).toBeInTheDocument();
    expect(
      requests.some((r) => (r.body as { couponCode?: string })?.couponCode === 'WELCOME10'),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Remove/ }));
    expect(await screen.findByLabelText('Coupon code')).toBeInTheDocument();
  });

  it('places the order with the confirmed fingerprint, empties the cart and opens the private link', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({
      routes: guestRoutes({
        'POST /orders': { status: 201, body: { order: orderOf(), accessToken: 'tok_abc-DEF' } },
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
      }),
    });
    const router = renderAt('/checkout');
    await enterEmail();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`));
    expect(router.state.location.hash).toBe('#token=tok_abc-DEF');
    expect(requests.find((r) => r.method === 'POST' && r.path === '/orders')?.body).toEqual({
      email: 'seed-customer-gb@example.com',
      items: [{ productId: TABLE, quantity: 2 }],
      fingerprint: quoteOf(2).fingerprint,
    });
    expect(localStorage.getItem('fena-test-task.cart.v1')).toBe('[]');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Order 3F2A9C1B' }),
    ).toBeInTheDocument();
  });

  it('moves a guest to the region of the order they just placed, so the header and the next prices agree', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    localStorage.setItem('fena-test-task.region', '"GB"');
    mockApi({
      routes: guestRoutes({
        'POST /orders': {
          status: 201,
          body: { order: orderOf({ country: 'IE', currency: 'EUR' }), accessToken: 'tok_abc-DEF' },
        },
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ country: 'IE', currency: 'EUR' })),
      }),
    });
    const router = renderAt('/checkout');
    await enterEmail();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`));
    expect(localStorage.getItem('fena-test-task.region')).toBe('"IE"');
  });

  it('titles the order page with its reference from the first paint, not after it loads', async () => {
    mockApi({ routes: { [`GET /orders/${ORDER_ID}`]: { pending: true } } });
    renderAt(`/orders/${ORDER_ID}#token=t`);
    await waitFor(() => expect(document.title).toBe('Order 3F2A9C1B · Fena Test Task'));
  });

  it('sends an Idempotency-Key and keeps it when the network dropped, so a retry cannot create a second order', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    let calls = 0;
    const requests = mockApi({
      routes: guestRoutes({
        'POST /orders': () => {
          calls += 1;
          if (calls === 1) return { networkError: true };
          return { status: 201, body: { order: orderOf(), accessToken: 'tok_abc-DEF' } };
        },
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
      }),
    });
    const router = renderAt('/checkout');
    await enterEmail();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);
    expect(await screen.findByText(/could not reach the server/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`));
    const keys = requests
      .filter((r) => r.method === 'POST' && r.path === '/orders')
      .map((r) => r.headers['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[0]).toBe(keys[1]);
  });

  it('keeps the Idempotency-Key on a 409 request in progress, so the next press replays the first order', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    let calls = 0;
    const requests = mockApi({
      routes: guestRoutes({
        'POST /orders': () => {
          calls += 1;
          if (calls === 1) return { networkError: true };
          if (calls === 2) {
            return problem(409, 'REQUEST_IN_PROGRESS', 'A request with this key is still running.');
          }
          return { status: 201, body: { order: orderOf(), accessToken: 'tok_abc-DEF' } };
        },
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
      }),
    });
    const router = renderAt('/checkout');
    await enterEmail();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);
    expect(await screen.findByText(/could not reach the server/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    expect(await screen.findByText(/still being placed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`));
    const keys = requests
      .filter((r) => r.method === 'POST' && r.path === '/orders')
      .map((r) => r.headers['idempotency-key']);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
  });

  it('shows the fresh quote and asks for confirmation again when the price changed (409)', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const fresh = quoteOf(2, { totalMinor: 33333, fingerprint: 'd'.repeat(64) });
    mockApi({
      routes: guestRoutes({
        'POST /orders': {
          status: 409,
          body: {
            type: 'urn:fena-test-task:problem:conflict',
            title: 'Conflict',
            status: 409,
            code: 'QUOTE_CHANGED',
            detail: 'The prices or the cart changed.',
            quote: fresh,
          },
        },
      }),
    });
    const router = renderAt('/checkout');
    await enterEmail();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);

    expect(await screen.findByText('The price changed')).toBeInTheDocument();
    expect(await screen.findByText('£333.33', { selector: 'dd' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/checkout');
    expect(localStorage.getItem('fena-test-task.cart.v1')).not.toBe('[]');
  });

  it('drops a coupon the server refuses when placing, and prices the cart without it', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({
      routes: guestRoutes({
        'POST /orders/quote': (request) => {
          const body = (request as { body: { couponCode?: string } }).body;
          return body.couponCode
            ? ok(
                quoteOf(2, {
                  coupon: { code: 'WELCOME10', discountPercentage: 10, category: null },
                  discountMinor: 2580,
                  netMinor: 23220,
                  vatMinor: 4644,
                  totalMinor: 27864,
                  fingerprint: 'c'.repeat(64),
                }),
              )
            : ok(quoteOf(2));
        },
        'POST /orders': problem(422, 'COUPON_EXHAUSTED', 'This coupon has been used up.'),
      }),
    });
    renderAt('/checkout');
    await enterEmail();
    fireEvent.change(await screen.findByLabelText('Coupon code'), {
      target: { value: 'WELCOME10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Discount (WELCOME10, 10%)')).toBeInTheDocument();
    const place = screen.getByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);

    expect(await screen.findByText('This coupon has been used up.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Discount (WELCOME10, 10%)')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('£309.60', { selector: 'dd' })).toBeInTheDocument();
    expect(requests.filter((r) => r.method === 'POST' && r.path === '/orders')).toHaveLength(1);
  });

  it('names the product when it ran out of stock while checking out', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    mockApi({
      routes: guestRoutes({
        'POST /orders': problem(
          409,
          'OUT_OF_STOCK',
          '"Oak Coffee Table" does not have enough stock.',
        ),
      }),
    });
    renderAt('/checkout');
    await enterEmail();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);
    expect(
      await screen.findByText('"Oak Coffee Table" does not have enough stock.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your cart' })).toHaveAttribute(
      'href',
      '/cart',
    );
  });

  it('skips the email step for a logged in customer, who orders with their session', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        'POST /orders/quote': ok(quoteOf(2)),
        'POST /orders': { status: 201, body: { order: orderOf(), accessToken: 'tok_zzz' } },
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
      },
    });
    const router = renderAt('/checkout');

    expect(await screen.findByText(/Ordering as/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`));
    // A customer needs no private token: the session opens the order.
    expect(router.state.location.hash).toBe('');
    const posted = requests.find((r) => r.method === 'POST' && r.path === '/orders')
      ?.body as Record<string, unknown>;
    expect(posted).not.toHaveProperty('email');
  });

  it('refetches the session and the quote when the account changed while ordering (CUSTOMER_CHANGED)', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        'POST /orders/quote': ok(quoteOf(2)),
        'POST /orders': problem(
          409,
          'CUSTOMER_CHANGED',
          'Your account details changed while you were ordering. Review your order and try again.',
        ),
      },
    });
    const router = renderAt('/checkout');

    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    const countOf = (method: string, path: string) =>
      requests.filter((r) => r.method === method && r.path === path).length;
    const sessionReads = countOf('GET', '/auth/me');
    const quotes = countOf('POST', '/orders/quote');
    fireEvent.click(place);

    expect(await screen.findByText(/Your account details changed/)).toBeInTheDocument();
    await waitFor(() => expect(countOf('GET', '/auth/me')).toBeGreaterThan(sessionReads));
    await waitFor(() => expect(countOf('POST', '/orders/quote')).toBeGreaterThan(quotes));
    expect(router.state.location.pathname).toBe('/checkout');
  });

  it('says the neutral text when the quote is refused for a suspended account', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    mockApi({
      user: CUSTOMER,
      routes: {
        'POST /orders/quote': problem(403, 'ACCOUNT_SUSPENDED', 'Suspended.'),
      },
    });
    renderAt('/checkout');
    expect(await screen.findByText(ACCOUNT_SUSPENDED_MESSAGE)).toBeInTheDocument();
    // The server text stays neutral; the page adds the way to reach support next to it.
    await expectSupportLink(screen.getByRole('alert'));
  });

  it('links the support address beside the neutral text when placing the order is refused for a suspended account', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    mockApi({
      user: CUSTOMER,
      routes: {
        'POST /orders/quote': ok(quoteOf(2)),
        'POST /orders': problem(403, 'ACCOUNT_SUSPENDED', 'Suspended.'),
      },
    });
    renderAt('/checkout');
    const place = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => expect(place).toBeEnabled());
    fireEvent.click(place);

    const alert = (await screen.findByText(ACCOUNT_SUSPENDED_MESSAGE)).closest('[role="alert"]');
    expect(alert).not.toBeNull();
    await expectSupportLink(alert as HTMLElement);
  });

  it('shows an empty cart as nothing to check out', async () => {
    mockApi();
    renderAt('/checkout');
    expect(
      await screen.findByText('Your cart is empty, so there is nothing to check out.'),
    ).toBeInTheDocument();
  });
});

describe('the order page', () => {
  it('shows lines, discount, VAT, total, status and a countdown from the server time', async () => {
    const requests = mockApi({
      routes: { [`GET /orders/${ORDER_ID}`]: ok(orderOf()) },
    });
    renderAt(`/orders/${ORDER_ID}#token=tok_secret`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Order 3F2A9C1B' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument();
    expect(screen.getByText(/2 × £129.00 excl. VAT/)).toBeInTheDocument();
    expect(screen.getByText('Discount (WELCOME10, 10%)')).toBeInTheDocument();
    expect(screen.getByText('VAT (20%)')).toBeInTheDocument();
    expect(screen.getByText('£278.64', { selector: 'dd' })).toBeInTheDocument();
    const timer = screen.getByRole('timer');
    expect(timer.textContent).toMatch(/^(10:00|09:5\d)$/);
    // The private token travels in a header, never in the URL that is requested.
    const read = requests.find((r) => r.path === `/orders/${ORDER_ID}`);
    expect(read?.headers['x-order-token']).toBe('tok_secret');
    expect(read?.path).not.toContain('tok_secret');
    expect(screen.getByRole('button', { name: 'Copy private link' })).toBeInTheDocument();
  });

  it('counts down by the server clock even when the browser clock is wrong', async () => {
    // The browser is an hour behind the server: only the difference between the two server
    // times (expiry minus now, 90 seconds) matters.
    const serverNow = Date.now() + 3_600_000;
    mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(
          orderOf({
            serverTime: new Date(serverNow).toISOString(),
            expiresAt: new Date(serverNow + 90_000).toISOString(),
          }),
        ),
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);
    const timer = await screen.findByRole('timer');
    expect(timer.textContent).toMatch(/^(01:30|01:29)$/);
  });

  it('shows an expired order as expired, with no countdown', async () => {
    mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'expired' })),
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);
    expect(await screen.findByText('This order expired')).toBeInTheDocument();
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it('says it could not find the order for a wrong or missing token', async () => {
    mockApi({
      routes: { [`GET /orders/${ORDER_ID}`]: problem(404, 'NOT_FOUND', 'Order not found.') },
    });
    renderAt(`/orders/${ORDER_ID}`);
    expect(
      await screen.findByRole('heading', { name: 'We could not find this order' }),
    ).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(`/orders/${ORDER_ID}`)}`,
    );
  });

  it('offers a logged in customer the way back to My orders and no private link card', async () => {
    mockApi({ user: CUSTOMER, routes: { [`GET /orders/${ORDER_ID}`]: ok(orderOf()) } });
    renderAt(`/orders/${ORDER_ID}`);
    expect(await screen.findByRole('link', { name: 'My orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    );
    expect(screen.queryByRole('button', { name: 'Copy private link' })).not.toBeInTheDocument();
  });
});

describe('My orders', () => {
  const list = (
    items: OrderListResponse['items'],
    extra: Partial<OrderListResponse> = {},
  ): OrderListResponse => ({ items, nextCursor: null, prevCursor: null, ...extra });
  const row = (id: string, status: 'pending' | 'paid' | 'expired', totalMinor: number) => ({
    id,
    status,
    currency: 'GBP' as const,
    totalMinor,
    itemCount: 2,
    createdAt: '2026-12-04T10:00:00.000Z',
    expiresAt: '2026-12-04T10:10:00.000Z',
  });

  it('lists the orders in the order given, with status badges, totals and links', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /orders': ok(
          list([
            row('aaaaaaaa-0000-4000-8000-000000000001', 'pending', 27864),
            row('bbbbbbbb-0000-4000-8000-000000000002', 'expired', 1999),
            row('cccccccc-0000-4000-8000-000000000003', 'paid', 500),
          ]),
        ),
      },
    });
    renderAt('/account/orders');

    const items = await screen.findAllByRole('listitem');
    const orderRows = items.filter((li) => li.querySelector('a[href^="/orders/"]'));
    expect(orderRows.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Order AAAAAAAA'),
      expect.stringContaining('Order BBBBBBBB'),
      expect.stringContaining('Order CCCCCCCC'),
    ]);
    expect(within(orderRows[0]!).getByText('Awaiting payment')).toBeInTheDocument();
    expect(within(orderRows[0]!).getByText('£278.64')).toBeInTheDocument();
    expect(within(orderRows[1]!).getByText('Expired')).toBeInTheDocument();
    expect(within(orderRows[2]!).getByText('Paid')).toBeInTheDocument();
    expect(within(orderRows[0]!).getByRole('link')).toHaveAttribute(
      'href',
      '/orders/aaaaaaaa-0000-4000-8000-000000000001',
    );
  });

  it('walks to older orders and back with Next and Previous, keeping the cursor in the URL', async () => {
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        'GET /orders': ok(
          list([row('aaaaaaaa-0000-4000-8000-000000000001', 'paid', 500)], {
            nextCursor: 'older',
          }),
        ),
        'GET /orders?cursor=newer': ok(
          list([row('aaaaaaaa-0000-4000-8000-000000000001', 'paid', 500)], {
            nextCursor: 'older',
          }),
        ),
        'GET /orders?cursor=older': ok(
          list([row('bbbbbbbb-0000-4000-8000-000000000002', 'expired', 1999)], {
            prevCursor: 'newer',
          }),
        ),
      },
    });
    const router = renderAt('/account/orders');

    expect(await screen.findByText('Order AAAAAAAA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Order BBBBBBBB')).toBeInTheDocument();
    expect(requests.some((r) => r.path === '/orders?cursor=older')).toBe(true);
    expect(router.state.location.search).toBe('?cursor=older');
    // The last page: Next is off, Previous leads back.
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Previous/ }));
    expect(await screen.findByText('Order AAAAAAAA')).toBeInTheDocument();
    expect(requests.some((r) => r.path === '/orders?cursor=newer')).toBe(true);
  });

  it('asks for the page size and the last page of my orders through the URL', async () => {
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        'GET /orders': ok(
          list([row('aaaaaaaa-0000-4000-8000-000000000001', 'paid', 500)], { nextCursor: 'older' }),
        ),
        'GET /orders?limit=10': ok(
          list([row('aaaaaaaa-0000-4000-8000-000000000001', 'paid', 500)], { nextCursor: 'older' }),
        ),
        'GET /orders?cursor=last&limit=10': ok(
          list([row('bbbbbbbb-0000-4000-8000-000000000002', 'expired', 1999)], {
            prevCursor: 'newer',
          }),
        ),
      },
    });
    const router = renderAt('/account/orders');
    await screen.findByText('Order AAAAAAAA');

    await chooseOption('Rows per page', '10');
    await waitFor(() => expect(requests.some((r) => r.path === '/orders?limit=10')).toBe(true));
    expect(router.state.location.search).toBe('?limit=10');

    fireEvent.click(screen.getByRole('button', { name: 'Last page of orders' }));
    expect(await screen.findByText('Order BBBBBBBB')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?limit=10&cursor=last');
    expect(screen.getByRole('button', { name: 'Last page of orders' })).toBeDisabled();
  });

  it('shows an empty state and keeps Orders in the header', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /orders': ok(list([])) } });
    renderAt('/account/orders');
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
    const header = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(header.getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
  });

  it('sends a logged out visitor to log in first', async () => {
    mockApi();
    const router = renderAt('/account/orders');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toBe('?next=%2Faccount%2Forders');
  });
});
