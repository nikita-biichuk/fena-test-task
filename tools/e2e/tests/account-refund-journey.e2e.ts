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
    await page
      .getByRole('navigation', { name: 'Account' })
      .getByRole('link', { name: 'Payments' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'My payments' })).toBeVisible();
    const attempt = page.getByRole('link', { name: new RegExp(`Order ${reference}`) });
    await expect(attempt).toBeVisible();
    await expect(attempt).toContainText(total);
    await beat(page);
  });

  await test.step('Open the order from My orders', async () => {
    await page
      .getByRole('navigation', { name: 'Account' })
      .getByRole('link', { name: 'Orders' })
      .click();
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
    // The order page is outside the account area, so go through the header's Account link.
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Account' })
      .click();
    await page
      .getByRole('navigation', { name: 'Account' })
      .getByRole('link', { name: 'Refunds' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'My refund requests' })).toBeVisible();
    const refund = page.getByRole('link', { name: new RegExp(`Order ${reference}`) });
    await expect(refund).toContainText('Refund requested');
  });

  const accountNav = page.getByRole('navigation', { name: 'Account' });
  const toasts = page.getByRole('region', { name: /Notifications/ });

  await test.step('Overview greets the customer and lists the order', async () => {
    await accountNav.getByRole('link', { name: 'Overview' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Hello, / })).toBeVisible();
    await expect(page.getByText('Paid orders', { exact: true })).toBeVisible();
    await expect(page.getByText('Open refunds', { exact: true })).toBeVisible();
    const latest = page.getByRole('region', { name: 'Latest orders' });
    await expect(
      latest.getByRole('link', { name: new RegExp(`Order ${reference}`) }),
    ).toContainText(total);
    await beat(page);
  });

  await test.step('Settings: the email is read only and the currency switch asks first', async () => {
    await accountNav.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await expect(page.getByLabel('Email', { exact: true })).toHaveAttribute('readonly', '');
    await expect(page.getByText('Your email cannot be changed here.')).toBeVisible();
    // Every contact support text is a mailto link naming the address, also the footer of the page.
    await expect(
      page
        .getByRole('contentinfo')
        .getByRole('link', { name: 'Email support@fena-test-task.example' }),
    ).toHaveAttribute('href', 'mailto:support@fena-test-task.example');

    const shopIn = page.getByRole('button', { name: /^Shop in: .*\. Change currency$/ });
    await shopIn.click();
    await page.getByRole('menuitemradio', { name: 'Euros (€ EUR)' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Shop in euros?' });
    await expect(confirm).toContainText('Your next orders will be in euros');
    await confirm.getByRole('button', { name: 'Switch to euros' }).click();
    await expect(toasts.getByText('Your next orders will be in euros')).toBeVisible();
    await expect(shopIn).toHaveAccessibleName(/, EUR\. Change currency$/);
    await beat(page);

    // The seed customer is shared with the other journeys, so put the currency back.
    await shopIn.click();
    await page.getByRole('menuitemradio', { name: 'Pounds (£ GBP)' }).click();
    await page
      .getByRole('alertdialog', { name: 'Shop in pounds?' })
      .getByRole('button', { name: 'Switch to pounds' })
      .click();
    await expect(shopIn).toHaveAccessibleName(/, GBP\. Change currency$/);
  });

  await test.step('Settings: change the name, save, and put it back', async () => {
    const name = page.getByLabel('Name', { exact: true });
    const original = await name.inputValue();
    await name.fill(`${original} Test`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(toasts.getByText('Settings saved')).toBeVisible();
    await beat(page);

    await name.fill(original);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await expect(name).toHaveValue(original);
  });
});
