import { expect, type Locator, type Page } from '@playwright/test';
import { test } from './fixtures';
import { loginLinkOf, type Mailpit } from './mailpit';

export const SEED = {
  customerGb: 'seed-customer-gb@example.com',
  customerGbName: 'Grace Thompson',
  admin: 'seed-admin@example.com',
} as const;

export function productCard(page: Page, name: string | RegExp): Locator {
  return page.getByRole('article', { name });
}

export async function addToCart(page: Page, name: string): Promise<void> {
  await productCard(page, name)
    .getByRole('button', { name: /^Add to cart/ })
    .click();
}

export async function readTotal(page: Page): Promise<string> {
  const total = page
    .getByRole('term')
    .filter({ hasText: /^Total$/ })
    .locator('xpath=following-sibling::*[1]');
  await expect(total).toHaveText(/\d/);
  return (await total.innerText()).trim();
}

async function readOrderReference(page: Page): Promise<string> {
  const heading = page.getByRole('heading', { level: 1, name: /^Order [0-9A-F]{8}$/ });
  await expect(heading).toBeVisible();
  return (await heading.innerText()).replace('Order ', '').trim();
}

export async function checkOutAs(page: Page, email: string): Promise<void> {
  await page.getByRole('link', { name: /^Cart, \d+ items?/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(/^Ordering for/)).toBeVisible();
}

export async function placeOrder(page: Page): Promise<string> {
  const placeOrderButton = page.getByRole('button', { name: 'Place order' });
  await expect(placeOrderButton).toBeEnabled();
  await placeOrderButton.click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}#token=/);
  await expect(page.getByText('Awaiting payment')).toBeVisible();
  await expect(page.getByRole('timer')).toBeVisible();
  return await readOrderReference(page);
}

export async function pay(page: Page, outcome: 'success' | 'fail'): Promise<void> {
  await page.getByRole('button', { name: `Pay (${outcome})` }).click();
}

export interface PaidOrder {
  reference: string;
  total: string;
}

/** It uses the real pages, so it also proves the path it takes. */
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
 * Takes the newest link from Mailpit (never one from an earlier run). `before` is what Mailpit held
 * before the request.
 */
async function openLoginLinkFromMailpit(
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

/** Typed by URL: the storefront has no link to it. */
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
