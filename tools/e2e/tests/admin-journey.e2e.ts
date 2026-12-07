import { expect, test } from '../support/fixtures';
import {
  buyAndPay,
  logInAdmin,
  logInCustomerFromOrder,
  productCard,
  requestRefund,
  SEED,
} from '../support/shop';

test('Admin journey: dashboard, refund approval, orders, audit log and theme', async ({
  page,
  mailpit,
  beat,
}) => {
  const adminNav = page.getByRole('navigation', { name: 'Admin' });
  const { reference, total } = await buyAndPay(page, 'Reusable Shopping Bag');

  await test.step('Set up: the customer logs in and asks for a refund, then logs out', async () => {
    await logInCustomerFromOrder(page, mailpit);
    await page.getByRole('link', { name: new RegExp(`Order ${reference}`) }).click();
    await requestRefund(page);
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  });

  await logInAdmin(page, mailpit);

  await test.step('The dashboard shows the numbers', async () => {
    await page.getByRole('button', { name: 'All time' }).click();
    await expect(page.getByRole('button', { name: 'All time' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('Orders by status')).toBeVisible();
    for (const status of ['Awaiting payment', 'Paid', 'Expired', 'Refunded']) {
      await expect(
        page
          .getByRole('region', { name: 'Orders and rates' })
          .getByRole('term')
          .filter({ hasText: new RegExp(`^${status}$`) }),
      ).toBeVisible();
    }
    await expect(page.getByText('Conversion', { exact: true })).toBeVisible();
    await expect(page.getByText('Refund rate', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Revenue by currency' })).toBeVisible();
    await expect(page.getByText('GBP net revenue')).toBeVisible();
    await expect(page.getByText('EUR net revenue')).toBeVisible();
    await beat(page, 2500);
  });

  const row = page.getByRole('table', { name: 'Refund requests' }).getByRole('row').filter({
    hasText: reference,
  });

  await test.step('Open the refunds queue and approve the request', async () => {
    await page.getByRole('link', { name: 'Open the refunds queue', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Refunds' })).toBeVisible();
    await expect(row).toContainText(SEED.customerGb);
    await expect(row).toContainText(total);
    await expect(row).toContainText('Requested');
    await beat(page);
    await row.getByRole('button', { name: `Approve the refund for order ${reference}` }).click();
    await expect(row).toContainText('Approved');
  });

  await test.step('Simulate the provider answering "success": the refund ends refunded', async () => {
    await row.getByRole('button', { name: 'Simulate refund success' }).click();
    // It leaves the open queue once the worker has finished it.
    await expect(row).toHaveCount(0, { timeout: 30_000 });
    await page.getByRole('button', { name: 'Refunded', exact: true }).click();
    await expect(row).toContainText('Refunded');
    await expect(row).toContainText('No further action');
    await beat(page);
  });

  await test.step('The refund email reached the customer in Mailpit', async () => {
    const mail = await mailpit.waitFor({
      to: SEED.customerGb,
      subject: new RegExp(`refund for order ${reference}`),
    });
    expect(mail.Text).toContain('has been completed');
    expect(mail.Text).toContain(total.slice(1));
  });

  await test.step('The orders list pages with Next, Previous, Last and First, and takes a page size', async () => {
    await adminNav.getByRole('link', { name: 'Orders' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Orders' })).toBeVisible();
    const orders = page.getByRole('table', { name: 'Orders' });
    await expect(orders).toBeVisible();
    await expect(page.getByText('Showing 20 orders')).toBeVisible();
    const firstOrderOf = async () => await orders.getByRole('link').first().innerText();
    const firstPage = await firstOrderOf();
    const previous = page.getByRole('button', { name: 'Previous page of orders' });
    const next = page.getByRole('button', { name: 'Next page of orders' });
    const last = page.getByRole('button', { name: 'Last page of orders' });
    const first = page.getByRole('button', { name: 'First page of orders' });
    await expect(previous).toBeDisabled();
    await next.click();
    await expect(page).toHaveURL(/cursor=/);
    await expect(previous).toBeEnabled();
    await expect(orders.getByRole('link').first()).not.toHaveText(firstPage);
    await beat(page);
    await previous.click();
    await expect(orders.getByRole('link').first()).toHaveText(firstPage);
    await expect(previous).toBeDisabled();
    await expect(first).toBeDisabled();
    await last.click();
    await expect(page).toHaveURL(/cursor=last/);
    await expect(next).toBeDisabled();
    await expect(last).toBeDisabled();
    await expect(first).toBeEnabled();
    await expect(previous).toBeFocused();
    await beat(page);
    await first.click();
    await expect(orders.getByRole('link').first()).toHaveText(firstPage);
    await page.getByLabel('Rows per page').click();
    await page.getByRole('option', { name: '10', exact: true }).click();
    await expect(page).toHaveURL(/limit=10/);
    await expect(page.getByText('Showing 10 orders')).toBeVisible();
    await page.getByLabel('Rows per page').click();
    await page.getByRole('option', { name: '20', exact: true }).click();
    await expect(page.getByText('Showing 20 orders')).toBeVisible();
  });

  await test.step('Find the order: it shows Refunded', async () => {
    await page
      .getByRole('searchbox', { name: 'Search by order ID or customer email' })
      .fill(reference);
    await page
      .getByRole('searchbox', { name: 'Search by order ID or customer email' })
      .press('Enter');
    await page.getByRole('link', { name: `Open order ${reference}` }).click();
    await expect(page.getByRole('heading', { level: 1, name: `Order ${reference}` })).toBeVisible();
    await expect(page.getByText('Refunded', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Refund' })).toBeVisible();
    await beat(page);
  });

  await test.step("Links lead to filtered lists: the customer's orders, then their refunds", async () => {
    const chips = page.getByRole('list', { name: 'Active filters' });
    await page.getByRole('link', { name: "Customer's other orders" }).click();
    await expect(page).toHaveURL(/customerId=/);
    await expect(chips).toContainText(`Customer: `);
    await expect(chips).toContainText(SEED.customerGb);
    await expect(
      page
        .getByRole('table', { name: 'Orders' })
        .getByRole('link', { name: `Open order ${reference}` }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Remove customer filter' }).click();
    await expect(chips).toBeHidden();
    await expect(page).not.toHaveURL(/customerId=/);

    await adminNav.getByRole('link', { name: 'Customers' }).click();
    const search = page.getByRole('searchbox', { name: 'Search by name or email' });
    await search.fill(SEED.customerGb);
    await search.press('Enter');
    const customerRow = page
      .getByRole('table', { name: 'Customers' })
      .getByRole('row')
      .filter({ hasText: SEED.customerGb });
    // The search reloads the list, which would close a menu opened on the rows it replaces.
    await expect(page).toHaveURL(/search=/);
    await expect(page.getByRole('table', { name: 'Customers' }).getByRole('row')).toHaveCount(2);
    await customerRow.getByRole('button', { name: /^More actions for/ }).click();
    await page.getByRole('menuitem', { name: 'View refunds' }).click();
    await expect(chips).toContainText(SEED.customerGb);
    await expect(
      page
        .getByRole('table', { name: 'Refund requests' })
        .getByRole('row')
        .filter({ hasText: reference }),
    ).toContainText('Refunded');
    await beat(page);
  });

  await test.step('The audit log shows the refund entries', async () => {
    await adminNav.getByRole('link', { name: 'Audit log' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();
    await page.getByLabel('Category').click();
    await page.getByRole('option', { name: 'Refunds' }).click();
    const audit = page.getByRole('table', { name: 'Audit log' });
    for (const action of [
      'Refund requested',
      'Refund approved',
      'Refund simulated',
      'Refund completed',
    ]) {
      await expect(audit.getByRole('row').filter({ hasText: action }).first()).toBeVisible();
    }
    await beat(page);
  });

  await test.step('Switch the theme to dark and back to light', async () => {
    await page.getByRole('button', { name: /^Theme:/ }).click();
    await page.getByRole('menuitemradio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await beat(page, 2000);
    await page.getByRole('button', { name: 'Theme: Dark' }).click();
    await page.getByRole('menuitemradio', { name: 'Light' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  await test.step('Create a product with an icon: it shows in the shop with that icon', async () => {
    const name = `Desk Lamp ${Date.now().toString(36)}`;
    await adminNav.getByRole('link', { name: 'Products' }).click();
    await page.getByRole('button', { name: 'New product' }).click();
    const dialog = page.getByRole('dialog', { name: 'New product' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('Description').fill('A small lamp for a desk.');
    await dialog.getByLabel('Price in GBP (£)').fill('24.50');
    await dialog.getByLabel('Stock available now').fill('7');
    await dialog.getByRole('button', { name: 'Icon: category icon' }).click();
    await page.getByRole('searchbox', { name: 'Search icons' }).fill('desk lamp');
    await page.getByRole('radio', { name: 'Desk lamp' }).click();
    await expect(dialog.getByRole('button', { name: 'Icon: Desk lamp' })).toBeVisible();
    await beat(page);
    await dialog.getByRole('button', { name: 'Create product' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('searchbox', { name: 'Search by name' }).fill(name);
    await page.getByRole('searchbox', { name: 'Search by name' }).press('Enter');
    await expect(page.getByRole('table', { name: 'Products' }).getByText(name)).toBeVisible();

    await page.goto('/');
    const card = productCard(page, name);
    await expect(card).toBeVisible();
    await expect(card.locator('svg.lucide-lamp-desk')).toBeVisible();
    await expect(card).toContainText('£29.40');
    await beat(page);
  });
});
