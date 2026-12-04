import { expect, test } from '@playwright/test';

// The seed customer of the brief that pays in pounds (see `pnpm db:seed`).
const SEED_CUSTOMER_EMAIL = 'seed-customer-gb@example.com';

test('a visitor browses, checks out as a seed customer, pays and sees the order as paid', async ({
  page,
}) => {
  // Browse.
  await page.goto('/');
  const table = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name: 'Oak Coffee Table' }) });
  await expect(table).toBeVisible();
  await expect(table.getByText('£154.80')).toBeVisible();

  // Add to cart.
  await table.getByRole('button', { name: /Add to cart/ }).click();
  await page.getByRole('link', { name: /^Cart, 1 item/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to checkout' }).click();

  // Check out with the email of a seed customer.
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible();
  await page.getByLabel('Email address').fill(SEED_CUSTOMER_EMAIL);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(SEED_CUSTOMER_EMAIL)).toBeVisible();
  const placeOrder = page.getByRole('button', { name: 'Place order' });
  await expect(placeOrder).toBeEnabled();
  await placeOrder.click();

  // The order waits for payment, with a countdown.
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}#token=/);
  await expect(page.getByText('Awaiting payment')).toBeVisible();
  await expect(page.getByRole('timer')).toBeVisible();

  // Pay successfully and see the order as paid.
  await page.getByRole('button', { name: 'Pay (success)' }).click();
  await expect(page.getByText('Payment received')).toBeVisible();
  await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pay (success)' })).toHaveCount(0);

  // The worker sends the confirmation email afterwards, and the timeline shows it.
  const timeline = page.getByRole('list', { name: 'Order timeline' });
  await expect(timeline.getByText('Order paid')).toBeVisible();
  await expect(timeline.getByText('Confirmation email sent')).toBeVisible({ timeout: 30_000 });
});
