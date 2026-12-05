import { expect, type Locator, type Page } from '@playwright/test';
import { test } from './fixtures';
import { loginLinkOf, type Mailpit } from './mailpit';

/** The people `pnpm db:seed` creates. The UK customer pays in pounds with 20% VAT. */
export const SEED = {
  customerGb: 'seed-customer-gb@example.com',
  customerGbName: 'Grace Thompson',
  admin: 'seed-admin@example.com',
} as const;

/** A product card of the shop page. */
export function productCard(page: Page, name: string | RegExp): Locator {
  return page.getByRole('article', { name });
}

/** Adds one unit of a product to the cart from the shop page. */
export async function addToCart(page: Page, name: string): Promise<void> {
  await productCard(page, name)
    .getByRole('button', { name: /^Add to cart/ })
    .click();
}

/** The Total row of the price breakdown on the page (cart, checkout or order), such as `£154.80`. */
export async function readTotal(page: Page): Promise<string> {
  const total = page
    .getByRole('term')
    .filter({ hasText: /^Total$/ })
    .locator('xpath=following-sibling::*[1]');
  await expect(total).toHaveText(/\d/);
  return (await total.innerText()).trim();
}

/** `£375.83` as the text an email uses for the same amount: `375.83 GBP`. */
export function asEmailAmount(total: string): string {
  const symbols: Record<string, string> = { '£': 'GBP', '€': 'EUR' };
  const code = symbols[total.charAt(0)];
  if (!code) throw new Error(`Unknown currency symbol in ${total}.`);
  return `${total.slice(1).replaceAll(',', '')} ${code}`;
}

/** The 8 character order number of the order page. */
export async function readOrderReference(page: Page): Promise<string> {
  const heading = page.getByRole('heading', { level: 1, name: /^Order [0-9A-F]{8}$/ });
  await expect(heading).toBeVisible();
  return (await heading.innerText()).replace('Order ', '').trim();
}

/** Opens the cart, goes to checkout and identifies as a seed customer by email (the guest checkout). */
export async function checkOutAs(page: Page, email: string): Promise<void> {
  await page.getByRole('link', { name: /^Cart, \d+ items?/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/^Ordering for/)).toBeVisible();
}

/** Places the order on screen and waits for its page, which is the countdown and the pay buttons. */
export async function placeOrder(page: Page): Promise<string> {
  const placeOrderButton = page.getByRole('button', { name: 'Place order' });
  await expect(placeOrderButton).toBeEnabled();
  await placeOrderButton.click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}#token=/);
  await expect(page.getByText('Awaiting payment')).toBeVisible();
  await expect(page.getByRole('timer')).toBeVisible();
  return await readOrderReference(page);
}

/** Pays the order on screen with the demo buttons. */
export async function pay(page: Page, outcome: 'success' | 'fail'): Promise<void> {
  await page.getByRole('button', { name: `Pay (${outcome})` }).click();
}

/** A paid order, as far as a journey that only needs one cares. */
export interface PaidOrder {
  reference: string;
  /** The total as shown, such as `£5.99`. */
  total: string;
}

/**
 * Set up for the journeys that start from a paid order: a guest buys one unit of a product as the
 * UK seed customer and pays. It uses the real pages, so it also proves the path it takes.
 */
export async function buyAndPay(page: Page, product: string): Promise<PaidOrder> {
  return await test.step(`Set up: buy ${product} as a guest and pay`, async () => {
    await page.goto('/');
    await addToCart(page, product);
    await checkOutAs(page, SEED.customerGb);
    const total = await readTotal(page);
    const reference = await placeOrder(page);
    await pay(page, 'success');
    await expect(page.getByText('Payment received')).toBeVisible();
    return { reference, total };
  });
}

/**
 * Presses the button that asked for a login link, takes the newest link from Mailpit (never one
 * from an earlier run), opens it and confirms. `before` is what Mailpit held before the request.
 */
export async function openLoginLinkFromMailpit(
  page: Page,
  mailpit: Mailpit,
  email: string,
  before: ReadonlySet<string>,
  confirm: RegExp,
): Promise<void> {
  const mail = await mailpit.waitFor({ to: email, subject: /login link/i, ignore: before });
  await page.goto(loginLinkOf(mail));
  await expect(page.getByRole('heading', { name: 'Ready to log in' })).toBeVisible();
  await page.getByRole('button', { name: confirm }).click();
}

/** Logs a customer in from the order page's "Log in to track your orders" button, through Mailpit. */
export async function logInCustomerFromOrder(page: Page, mailpit: Mailpit): Promise<void> {
  await test.step('Log in with the magic link from Mailpit', async () => {
    const before = await mailpit.knownIds(SEED.customerGb);
    await page.getByRole('button', { name: 'Log in to track your orders' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    await openLoginLinkFromMailpit(
      page,
      mailpit,
      SEED.customerGb,
      before,
      /^Continue to your account/,
    );
    await expect(page).toHaveURL(/\/account\/orders$/);
    await expect(page.getByRole('heading', { level: 1, name: 'My orders' })).toBeVisible();
  });
}

/** Logs the seed admin in at `/admin/login` (typed by URL: the storefront has no link to it). */
export async function logInAdmin(page: Page, mailpit: Mailpit): Promise<void> {
  await test.step('Log in to the admin console with the magic link from Mailpit', async () => {
    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Admin login' })).toBeVisible();
    const before = await mailpit.knownIds(SEED.admin);
    await page.getByLabel('Email address').fill(SEED.admin);
    await page.getByRole('button', { name: 'Email me a login link' }).click();
    await expect(page.getByRole('heading', { name: /we've sent a link/ })).toBeVisible();
    await openLoginLinkFromMailpit(
      page,
      mailpit,
      SEED.admin,
      before,
      /^Continue to the admin console/,
    );
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  });
}

/** From a paid order of a logged in customer: asks for the full refund and sees it requested. */
export async function requestRefund(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Request a refund' }).click();
  const dialog = page.getByRole('dialog', { name: 'Request a full refund?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Request refund' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('status', { name: 'Refund status' })).toContainText(
    'Refund requested',
  );
}
