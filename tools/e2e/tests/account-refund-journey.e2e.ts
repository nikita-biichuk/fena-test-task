import { expect, test } from '../support/fixtures';
import { buyAndPay, logInCustomerFromOrder } from '../support/shop';

test('Account journey: log in with a magic link, see orders and payments, request a refund', async ({
  page,
  mailpit,
  beat,
}) => {
  const { reference, total } = await buyAndPay(page, 'Reusable Shopping Bag');

  await test.step('Offered to log in from the paid order', async () => {
    await expect(page.getByText('Track your orders', { exact: true })).toBeVisible();
    await beat(page);
  });

  await logInCustomerFromOrder(page, mailpit);

  await test.step('My orders lists the paid order', async () => {
    const row = page.getByRole('link', { name: new RegExp(`Order ${reference}`) });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Paid');
    await expect(row).toContainText(total);
    await beat(page);
  });

  await test.step('My payments lists the payment', async () => {
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('menuitem', { name: 'My payments' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'My payments' })).toBeVisible();
    const attempt = page.getByRole('link', { name: new RegExp(`Order ${reference}`) });
    await expect(attempt).toBeVisible();
    await expect(attempt).toContainText(total);
    await beat(page);
  });

  await test.step('Open the order from My orders', async () => {
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('menuitem', { name: 'My orders' }).click();
    await page.getByRole('link', { name: new RegExp(`Order ${reference}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: `Order ${reference}` })).toBeVisible();
    await expect(page.getByText('Payment received')).toBeVisible();
  });

  await test.step('Request a full refund and see "Refund requested"', async () => {
    await page.getByRole('button', { name: 'Request a refund' }).click();
    const dialog = page.getByRole('dialog', { name: 'Request a full refund?' });
    await expect(dialog).toBeVisible();
    await beat(page);
    await dialog.getByRole('button', { name: 'Request refund' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status', { name: 'Refund status' })).toContainText(
      'Refund requested',
    );
    await beat(page);
  });

  await test.step('My refunds shows the request', async () => {
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('menuitem', { name: 'My refunds' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'My refund requests' })).toBeVisible();
    const refund = page.getByRole('link', { name: new RegExp(`Order ${reference}`) });
    await expect(refund).toContainText('Refund requested');
  });
});
