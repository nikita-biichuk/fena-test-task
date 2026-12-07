import { expect, test } from '../support/fixtures';
import { logInAdmin } from '../support/shop';

test('Support ticket journey: a guest writes, the confirmation arrives, the admin answers and closes it', async ({
  page,
  mailpit,
  beat,
}) => {
  const guestEmail = `guest-${Date.now()}@example.com`;
  const subject = `Where is my parcel ${Date.now()}`;
  let reference = '';

  await test.step('A guest opens the shop and sends a message with the Contact support button', async () => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Contact support' }).click();
    const dialog = page.getByRole('dialog', { name: 'Contact support' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Your email address').fill(guestEmail);
    await dialog.getByLabel('Subject').fill(subject);
    await dialog.getByLabel('Message').fill('It has been a week.\nPlease tell me where it is.');
    await beat(page);
    await dialog.getByRole('button', { name: 'Send message' }).click();
    const sent = dialog.getByRole('status');
    await expect(sent).toContainText('Your message was sent');
    reference = (await sent.innerText()).match(/T-[0-9A-F]{8}/)?.[0] ?? '';
    expect(reference).toMatch(/^T-[0-9A-F]{8}$/);
    await beat(page);
    await dialog.getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog).toBeHidden();
  });

  await test.step('The confirmation reached the guest in Mailpit, with the number and none of their words', async () => {
    const mail = await mailpit.waitFor({
      to: guestEmail,
      subject: new RegExp(`ticket ${reference}`),
    });
    expect(mail.Text).toContain(reference);
    expect(mail.Text).not.toContain('It has been a week');
    expect(mail.Text).not.toContain(subject);
  });

  await logInAdmin(page, mailpit);

  await test.step('The admin sees the open ticket in the nav and on the list', async () => {
    const nav = page.getByRole('navigation', { name: 'Admin' });
    await expect(nav.getByRole('link', { name: /^Tickets/ })).toContainText('open');
    await expect(page.getByRole('link', { name: 'Open the tickets list' })).toBeVisible();
    await nav.getByRole('link', { name: /^Tickets/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tickets' })).toBeVisible();
    const row = page.getByRole('table', { name: 'Support tickets' }).getByRole('row').filter({
      hasText: reference,
    });
    await expect(row).toContainText(subject);
    await expect(row).toContainText('Guest');
    await expect(row).toContainText(guestEmail);
    await beat(page);
    await row.getByRole('link', { name: `Open ticket ${reference}` }).click();
  });

  await test.step('The ticket shows the message as plain text and a reply link to the sender', async () => {
    await expect(
      page.getByRole('heading', { level: 1, name: `Ticket ${reference}` }),
    ).toBeVisible();
    await expect(page.getByText('email not verified')).toBeVisible();
    await expect(page.getByText('Please tell me where it is.')).toBeVisible();
    const reply = page.getByRole('link', { name: 'Reply by email' });
    const href = (await reply.getAttribute('href')) ?? '';
    expect(href.startsWith(`mailto:${guestEmail}?subject=`)).toBe(true);
    expect(decodeURIComponent(href)).toContain(`Re: [${reference}] ${subject}`);
    await beat(page);
  });

  await test.step('Closing the ticket moves it off the open list', async () => {
    await page.getByRole('button', { name: 'Close ticket' }).click();
    await expect(page.getByRole('button', { name: 'Reopen ticket' })).toBeVisible();
    await page.getByRole('link', { name: 'All tickets' }).click();
    const list = page.getByRole('table', { name: 'Support tickets' });
    const row = list.getByRole('row').filter({ hasText: reference });
    await expect(row).toHaveCount(0);
    await page.getByRole('button', { name: 'Closed', exact: true }).click();
    await expect(row).toContainText('Closed');
    await beat(page);
  });
});
