import { expect, test } from '../support/fixtures';
import { addToCart, checkOutAs, logInAdmin, placeOrder, SEED } from '../support/shop';

// Waits out a one minute payment window, so `pnpm e2e` leaves it out (see `--grep-invert @slow`).
test(
  'Expiry journey: an unpaid order expires by itself, then Reorder refills checkout',
  { tag: '@slow' },
  async ({ page, newContext, mailpit, beat }) => {
    test.setTimeout(240_000);
    const adminPage = await (await newContext()).newPage();
    const minutes = adminPage.getByLabel(/Minutes to pay/);
    let originalMinutes: string | undefined;

    async function saveMinutes(value: string): Promise<void> {
      await adminPage
        .getByRole('navigation', { name: 'Admin' })
        .getByRole('link', { name: 'Settings' })
        .click();
      await expect(adminPage.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
      await minutes.fill(value);
      await adminPage.getByRole('button', { name: 'Save changes' }).click();
      // The form starts again from the stored values once saved, so it reads "Nothing to save." with the new number.
      await expect(adminPage.getByText('Nothing to save.')).toBeVisible();
      await adminPage.reload();
      await expect(minutes).toHaveValue(value);
    }

    try {
      await logInAdmin(adminPage, mailpit);

      await test.step('As admin, set the minutes to pay to 1', async () => {
        await adminPage
          .getByRole('navigation', { name: 'Admin' })
          .getByRole('link', { name: 'Settings' })
          .click();
        await expect(minutes).toHaveValue(/\d+/);
        originalMinutes = await minutes.inputValue();
        await saveMinutes('1');
        await beat(adminPage);
      });

      await test.step('As a shopper, place an order with one minute to pay', async () => {
        await page.goto('/');
        await addToCart(page, 'Reusable Shopping Bag');
        await checkOutAs(page, SEED.customerGb);
        await placeOrder(page);
        await expect(page.getByRole('timer')).toHaveText(/^0[01]:\d\d$/);
      });

      await test.step('Watch the order expire on its own', async () => {
        await expect(page.getByText('This order expired')).toBeVisible({ timeout: 120_000 });
        await expect(page.getByText('Expired', { exact: true }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: 'Pay (success)' })).toHaveCount(0);
        await beat(page);
      });

      await test.step('Reorder: checkout is prefilled with the same items', async () => {
        await page.getByRole('button', { name: 'Reorder these items' }).click();
        await expect(page).toHaveURL(/\/checkout$/);
        await expect(page.getByText('We refilled your cart from your earlier order')).toBeVisible();
        await expect(page.getByLabel('Email address')).toHaveValue(SEED.customerGb);
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByText('Reusable Shopping Bag')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Place order' })).toBeEnabled();
        await beat(page);
      });
    } finally {
      if (originalMinutes !== undefined) {
        await test.step('Put the minutes to pay back', async () => {
          await saveMinutes(originalMinutes ?? '10');
        });
      }
    }
  },
);
