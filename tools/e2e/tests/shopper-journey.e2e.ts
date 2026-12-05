import { MAILPIT_URL } from '../support/mailpit';
import { expect, test } from '../support/fixtures';
import {
  addToCart,
  asEmailAmount,
  pay,
  placeOrder,
  productCard,
  readTotal,
  SEED,
} from '../support/shop';

test('Shopper journey: browse, switch region, check out with a coupon, pay and get the email', async ({
  page,
  context,
  mailpit,
  beat,
}) => {
  const oakTable = productCard(page, 'Oak Coffee Table');

  await test.step('Browse the shop, prices in pounds', async () => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: /Furniture and electronics/ }),
    ).toBeVisible();
    await expect(
      page.getByText('Prices are in GBP and include 20% VAT for United Kingdom.'),
    ).toBeVisible();
    await expect(oakTable.getByText('£154.80')).toBeVisible();
    await beat(page);
  });

  await test.step('Switch the region to Ireland: euro prices, other range', async () => {
    await page.getByRole('button', { name: /^Region: United Kingdom, GBP/ }).click();
    await page.getByRole('menuitemradio', { name: /Ireland/ }).click();
    await expect(
      page.getByText('Prices are in EUR and include 23% VAT for Ireland.'),
    ).toBeVisible();
    await expect(oakTable.getByText('€183.27')).toBeVisible();
    await expect(
      productCard(page, /Chesterfield Sofa/).getByText('Not sold in this currency'),
    ).toBeVisible();
    await expect(productCard(page, 'Dublin Writing Desk').getByText('€429.27')).toBeVisible();
    await beat(page);
  });

  await test.step('Switch back to the United Kingdom: pounds again', async () => {
    await page.getByRole('button', { name: /^Region: Ireland, EUR/ }).click();
    await page.getByRole('menuitemradio', { name: /United Kingdom/ }).click();
    await expect(oakTable.getByText('£154.80')).toBeVisible();
    await expect(productCard(page, /Chesterfield Sofa/).getByText('£1,078.80')).toBeVisible();
  });

  await test.step('Add the coffee table and the headphones to the cart', async () => {
    await addToCart(page, 'Oak Coffee Table');
    await expect(oakTable.getByText('1 in cart')).toBeVisible();
    await addToCart(page, 'Wireless Headphones');
    await expect(page.getByRole('link', { name: 'Cart, 2 items' })).toBeVisible();
  });

  await test.step('Open the cart and order two coffee tables', async () => {
    await page.getByRole('link', { name: 'Cart, 2 items' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeVisible();
    await page.getByRole('button', { name: 'Increase quantity of Oak Coffee Table' }).click();
    await expect(page.getByRole('textbox', { name: 'Quantity of Oak Coffee Table' })).toHaveValue(
      '2',
    );
    await expect(page.getByRole('link', { name: 'Cart, 3 items' })).toBeVisible();
    await expect(page.getByText('Order summary')).toBeVisible();
    await beat(page);
  });

  const totalBeforeCoupon = await test.step('Go to checkout as a seed customer', async () => {
    await page.getByRole('link', { name: 'Go to checkout' }).click();
    await page.getByLabel('Email address').fill(SEED.customerGb);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText(/^Ordering for/)).toBeVisible();
    await expect(page.getByText('Oak Coffee Table')).toBeVisible();
    await expect(page.getByText('Wireless Headphones')).toBeVisible();
    return await readTotal(page);
  });

  const total =
    await test.step('Apply the coupon WELCOME10 and read the price breakdown', async () => {
      await page.getByLabel('Coupon code').fill('WELCOME10');
      await page.getByRole('button', { name: 'Apply' }).click();
      await expect(page.getByText('Coupon WELCOME10 applied')).toBeVisible();
      await expect(page.getByText('Discount (WELCOME10, 10%)')).toBeVisible();
      await expect(page.getByText('VAT (20%)')).toBeVisible();
      await expect(page.getByRole('term').filter({ hasText: /^Subtotal$/ })).toBeVisible();
      await expect(page.getByRole('term').filter({ hasText: /^Net$/ })).toBeVisible();
      await expect(async () => {
        expect(await readTotal(page)).not.toBe(totalBeforeCoupon);
      }).toPass();
      await beat(page);
      return await readTotal(page);
    });

  const reference = await test.step('Place the order and see the countdown', async () => {
    const orderReference = await placeOrder(page);
    await expect(page.getByText('Discount (WELCOME10, 10%)')).toBeVisible();
    expect(await readTotal(page)).toBe(total);
    await beat(page);
    return orderReference;
  });

  await test.step('Pay (fail): the order stays open and payable', async () => {
    await pay(page, 'fail');
    await expect(page.getByRole('alert').filter({ hasText: 'Payment failed' })).toBeVisible();
    await expect(page.getByText('Awaiting payment')).toBeVisible();
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay (success)' })).toBeEnabled();
    await beat(page);
  });

  await test.step('Pay (success): the order is paid', async () => {
    await pay(page, 'success');
    await expect(page.getByText('Payment received')).toBeVisible();
    await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay (success)' })).toHaveCount(0);
    const timeline = page.getByRole('list', { name: 'Order timeline' });
    await expect(timeline.getByText('Order paid')).toBeVisible();
    await expect(timeline.getByText('Confirmation email sent')).toBeVisible({ timeout: 30_000 });
    await beat(page);
  });

  await test.step('The confirmation email is in Mailpit with the order total', async () => {
    const mail = await mailpit.waitFor({
      to: SEED.customerGb,
      subject: new RegExp(`order ${reference} is confirmed`),
    });
    expect(mail.Text).toContain(`Total paid: ${asEmailAmount(total)}`);
    expect(mail.Text).toContain('Discount: ');
    const inbox = await context.newPage();
    await inbox.goto(`${MAILPIT_URL}/view/${mail.ID}`);
    await expect(inbox.getByText(`order ${reference} is confirmed`).first()).toBeVisible();
    await beat(inbox, 2500);
    await inbox.close();
  });
});
