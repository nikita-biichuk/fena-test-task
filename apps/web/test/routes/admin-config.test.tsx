import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  SETTING_DEFAULTS,
  type DashboardResponse,
} from '@fena-test-task/shared';
import { cancelConfirm, chooseOption, openConfirm } from '../helpers/controls';
import {
  emailPage,
  failedEmail,
  previewOf,
  settingsOf,
  templateOf,
  templatesRoute,
} from '../helpers/fixtures';
import { ADMIN, mockApi, ok, problem, renderAt } from '../helpers/api';

const at = '2026-12-04T10:00:00.000Z';

const dashboardOf = (overrides: Partial<DashboardResponse> = {}): DashboardResponse => ({
  range: '7d',
  ordersByStatus: { pending: 1, paid: 2, expired: 1, refunded: 1 },
  conversion: { paid: 3, expired: 1, rate: 0.75 },
  refundRate: { refunded: 1, paid: 3, rate: 1 / 3 },
  failedEmails: 2,
  revenue: [
    { currency: 'GBP', paidMinor: 15000, refundedMinor: 12000, netMinor: 3000 },
    { currency: 'EUR', paidMinor: 8000, refundedMinor: 0, netMinor: 8000 },
  ],
  ...overrides,
});

describe('admin dashboard', () => {
  it('shows orders by status, conversion, refund rate, failed emails and revenue per currency', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboardOf()) } });
    renderAt('/admin');

    const rates = await screen.findByRole('region', { name: 'Orders and rates' });
    expect(within(rates).getByText('Awaiting payment')).toBeInTheDocument();
    const dts = within(rates).getAllByRole('term');
    expect(dts.map((term) => term.textContent)).toEqual([
      'Awaiting payment',
      'Paid',
      'Expired',
      'Refunded',
    ]);
    expect(within(rates).getByText('75%')).toBeInTheDocument();
    expect(within(rates).getByText(/paid of 4 paid or expired/)).toHaveTextContent(
      '3 paid of 4 paid or expired',
    );
    expect(within(rates).getByText('33.3%')).toBeInTheDocument();
    expect(within(rates).getByText(/refunded of 3 paid/)).toHaveTextContent('1 refunded of 3 paid');
    const failedCard = within(rates)
      .getByText('Failed emails')
      .closest('[data-slot="card"]') as HTMLElement;
    expect(within(failedCard).getByText('2')).toBeInTheDocument();
    expect(within(rates).getByRole('link', { name: 'Review failed emails' })).toHaveAttribute(
      'href',
      '/admin/emails',
    );

    // Revenue: one card per currency, net, paid and refunded. Never one combined figure.
    const revenue = await screen.findByRole('heading', { name: 'Revenue by currency' });
    const section = revenue.closest('section') as HTMLElement;
    expect(within(section).getByText('GBP net revenue')).toBeInTheDocument();
    expect(within(section).getByText('£30.00')).toBeInTheDocument();
    expect(within(section).getByText('£150.00')).toBeInTheDocument();
    expect(within(section).getByText('−£120.00')).toBeInTheDocument();
    expect(within(section).getByText('EUR net revenue')).toBeInTheDocument();
    expect(within(section).getAllByText('€80.00')).toHaveLength(2); // net and paid
    expect(within(section).getByText(/never added together/i)).toBeInTheDocument();
    expect(within(section).queryByText(/110/)).toBeNull();
  });

  it('asks the server for the window picked, and keeps it in the URL', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/dashboard?range=7d': ok(dashboardOf()),
        'GET /admin/dashboard?range=30d': ok(dashboardOf({ range: '30d', failedEmails: 5 })),
        'GET /admin/dashboard?range=all': ok(dashboardOf({ range: 'all' })),
      },
    });
    const router = renderAt('/admin');
    const group = await screen.findByRole('group', { name: 'Time window' });
    expect(within(group).getByRole('button', { name: 'Last 7 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(group).getByRole('button', { name: 'Last 30 days' }));
    await waitFor(() =>
      expect(requests.some((r) => r.path === '/admin/dashboard?range=30d')).toBe(true),
    );
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(router.state.location.search).toBe('?range=30d');
    expect(await screen.findByText('5')).toBeInTheDocument();

    fireEvent.click(within(group).getByRole('button', { name: 'All time' }));
    await waitFor(() =>
      expect(requests.some((r) => r.path === '/admin/dashboard?range=all')).toBe(true),
    );
  });

  it('opens on the window named in the URL', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/dashboard?range=all': ok(dashboardOf({ range: 'all' })) },
    });
    renderAt('/admin?range=all');
    await screen.findByRole('region', { name: 'Orders and rates' });
    expect(
      requests.filter((r) => r.path.startsWith('/admin/dashboard')).map((r) => r.path),
    ).toEqual(['/admin/dashboard?range=all']);
  });

  it('colours each figure by what it means: status dots, card tiles and paid versus refunded', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboardOf()) } });
    renderAt('/admin');
    const rates = await screen.findByRole('region', { name: 'Orders and rates' });
    const dotTones = within(rates)
      .getAllByRole('term')
      .map((term) => term.querySelector('[data-tone]')?.getAttribute('data-tone'));
    expect(dotTones).toEqual(['warning', 'success', 'destructive', 'neutral']);
    const tileOf = (title: string) =>
      within(rates)
        .getByText(title)
        .closest('[data-slot="card"]')
        ?.querySelector('[data-tone]')
        ?.getAttribute('data-tone');
    expect(tileOf('Conversion')).toBe('success');
    expect(tileOf('Refund rate')).toBe('warning');
    expect(tileOf('Failed emails')).toBe('destructive');
    const section = (await screen.findByRole('heading', { name: 'Revenue by currency' })).closest(
      'section',
    ) as HTMLElement;
    expect(within(section).getByText('£150.00')).toHaveClass('text-success');
    expect(within(section).getByText('−£120.00')).toHaveClass('text-destructive');
  });

  it('shows the failed emails tile in green when every email went out', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/dashboard?range=7d': ok(dashboardOf({ failedEmails: 0 })) },
    });
    renderAt('/admin');
    const rates = await screen.findByRole('region', { name: 'Orders and rates' });
    const card = within(rates).getByText('Failed emails').closest('[data-slot="card"]');
    expect(card?.querySelector('[data-tone]')).toHaveAttribute('data-tone', 'success');
  });

  it('shows a dash instead of a rate with nothing to divide by, and an empty revenue message', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/dashboard?range=7d': ok(
          dashboardOf({
            ordersByStatus: { pending: 0, paid: 0, expired: 0, refunded: 0 },
            conversion: { paid: 0, expired: 0, rate: null },
            refundRate: { refunded: 0, paid: 0, rate: null },
            failedEmails: 0,
            revenue: [],
          }),
        ),
      },
    });
    renderAt('/admin');
    expect(await screen.findAllByText('—')).toHaveLength(2);
    expect(screen.getAllByText('Nothing to compare yet.')).toHaveLength(2);
    expect(screen.getByText(/No paid orders or refunds in the last 7 days/)).toBeInTheDocument();
    expect(screen.getByText('Every email went out. Nothing to retry.')).toBeInTheDocument();
  });

  it('links to the refunds queue and to Bull Board in a new tab', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboardOf()) } });
    renderAt('/admin');
    const shortcuts = await screen.findByRole('region', { name: 'Shortcuts' });
    expect(within(shortcuts).getByRole('link', { name: 'Open the refunds queue' })).toHaveAttribute(
      'href',
      '/admin/refunds',
    );
    const board = within(shortcuts).getByRole('link', { name: /Open Bull Board/ });
    expect(board).toHaveAttribute('href', '/api/admin/queues/');
    expect(board).toHaveAttribute('target', '_blank');
    expect(board).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('shows an error with a retry', async () => {
    let fail = true;
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/dashboard?range=7d': () =>
          fail ? problem(500, 'INTERNAL_ERROR', 'x') : ok(dashboardOf()),
      },
    });
    renderAt('/admin');
    expect(await screen.findByText(/We could not load the dashboard/)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Orders and rates' })).toBeInTheDocument();
  });
});

describe('admin layout', () => {
  it('links every admin page, and Bull Board as a plain link in a new tab', async () => {
    // The open ticket count is still loading, so the link texts are the bare labels.
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/dashboard?range=7d': ok(dashboardOf()),
        'GET /admin/tickets/counts': { pending: true },
      },
    });
    renderAt('/admin');
    const nav = await screen.findByRole('navigation', { name: 'Admin' });
    const hrefs = within(nav)
      .getAllByRole('link')
      .map((link) => [
        link.textContent?.replace(/\(opens in a new tab\)/, '').trim(),
        link.getAttribute('href'),
      ]);
    expect(hrefs).toEqual([
      ['Dashboard', '/admin'],
      ['Orders', '/admin/orders'],
      ['Transactions', '/admin/transactions'],
      ['Refunds', '/admin/refunds'],
      ['Customers', '/admin/customers'],
      ['Products', '/admin/products'],
      ['Coupons', '/admin/coupons'],
      ['Tickets', '/admin/tickets'],
      ['Failed emails', '/admin/emails'],
      ['Audit log', '/admin/audit'],
      ['Settings', '/admin/settings'],
      ['Email templates', '/admin/templates'],
      ['Queues (Bull Board)', '/api/admin/queues/'],
      ['Back to shop', '/'],
    ]);
    const board = within(nav).getByRole('link', { name: /Queues \(Bull Board\)/ });
    expect(board).toHaveAttribute('target', '_blank');
    expect(board).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('opens the nav in a sheet on a phone and closes it when a link is followed', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboardOf()) } });
    const router = renderAt('/admin');
    fireEvent.click(await screen.findByRole('button', { name: 'Open admin menu' }));
    const sheet = await screen.findByRole('dialog', { name: 'Admin menu' });
    const nav = within(sheet).getByRole('navigation', { name: 'Admin' });
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    fireEvent.click(within(nav).getByRole('link', { name: 'Orders' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/orders'));
  });

  it('keeps the main region able to shrink, so a wide table cannot widen the page', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboardOf()) } });
    renderAt('/admin');
    await screen.findByRole('navigation', { name: 'Admin' });
    expect(screen.getByRole('main')).toHaveClass('min-w-0');
  });
});

describe('admin failed emails', () => {
  it('lists the failed emails with their last error and a Retry on each', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': emailPage([
          failedEmail(),
          failedEmail({
            id: 'e2',
            type: 'magic_link',
            to: 'ada@example.com',
            target: null,
            lastError: 'Connection refused',
          }),
        ]),
      },
    });
    renderAt('/admin/emails');
    const table = await screen.findByRole('table', { name: 'Failed emails' });
    expect(within(table).getByText('Order confirmation')).toBeInTheDocument();
    expect(
      within(table).getByText('Simulated email failure (emailFailureRate)'),
    ).toBeInTheDocument();
    expect(within(table).getByText('Connection refused')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Order 3F2A9C1B' })).toHaveAttribute(
      'href',
      '/admin/orders/3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
    );
    expect(
      within(table).getByRole('button', {
        name: 'Retry the order confirmation to grace@example.com',
      }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole('button', { name: 'Retry the login link to ada@example.com' }),
    ).toBeInTheDocument();
  });

  it('retries a row, tells the admin, and the row leaves the list', async () => {
    let emails = [failedEmail()];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': () => emailPage(emails),
        'POST /admin/emails/e1/retry': () => {
          emails = [];
          return ok({ email: { id: 'e1', status: 'pending' } });
        },
      },
    });
    renderAt('/admin/emails');
    fireEvent.click(await screen.findByRole('button', { name: /Retry the order confirmation/ }));
    expect(await screen.findByText(/Queued again/)).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST' && r.path === '/admin/emails/e1/retry')).toBe(
      true,
    );
    expect(await screen.findByText('No failed emails')).toBeInTheDocument();
  });

  it('asks first, then retries every failed email of the filter in one go and says how many are left', async () => {
    let emails = [failedEmail(), failedEmail({ id: 'e2', type: 'magic_link' })];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': () => emailPage(emails),
        'POST /admin/emails/retry-all': () => {
          emails = [];
          return ok({ retried: 2, remaining: 0 });
        },
      },
    });
    renderAt('/admin/emails');
    fireEvent.click(await screen.findByRole('button', { name: 'Retry all' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Retry all failed emails?' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    // Nothing was sent before the confirm.
    expect(requests.some((r) => r.path === '/admin/emails/retry-all')).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry all' }));
    expect(await screen.findByText('Queued 2 emails again')).toBeInTheDocument();
    const sent = requests.find((r) => r.path === '/admin/emails/retry-all');
    expect(sent?.method).toBe('POST');
    expect(sent?.body).toEqual({});
    expect(await screen.findByText('No failed emails')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry all' })).not.toBeInTheDocument();
  });

  it('retries only the type the list is filtered to', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': emailPage([failedEmail({ id: 'e2', type: 'magic_link' })]),
        'POST /admin/emails/retry-all': ok({ retried: 1, remaining: 3 }),
      },
    });
    renderAt('/admin/emails?type=magic_link');
    fireEvent.click(await screen.findByRole('button', { name: 'Retry all' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Retry all failed login link emails?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry all' }));
    expect(await screen.findByText(/3 more failed emails are left/)).toBeInTheDocument();
    expect(requests.find((r) => r.path === '/admin/emails/retry-all')?.body).toEqual({
      type: 'magic_link',
    });
  });

  it('explains a retry the server refused because the row is not failed any more', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': emailPage([failedEmail()]),
        'POST /admin/emails/e1/retry': problem(
          409,
          'CONFLICT',
          'Only failed emails can be retried. This one is sent.',
        ),
      },
    });
    renderAt('/admin/emails');
    fireEvent.click(await screen.findByRole('button', { name: /Retry the order confirmation/ }));
    expect(await screen.findByText(/not failed any more/)).toBeInTheDocument();
  });

  it('says there is nothing to retry when no email failed', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/emails?*': emailPage([]) } });
    renderAt('/admin/emails');
    expect(await screen.findByText('No failed emails')).toBeInTheDocument();
  });

  it('filters by type and sorts on the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/emails?*': emailPage([failedEmail()]) },
    });
    renderAt('/admin/emails');
    await screen.findByRole('table', { name: 'Failed emails' });
    await chooseOption('Email type', 'Login link');
    await waitFor(() => expect(requests.at(-1)?.path).toContain('type=magic_link'));
    fireEvent.click(
      within(screen.getByRole('columnheader', { name: /Attempts/ })).getByRole('button'),
    );
    await waitFor(() => expect(requests.at(-1)?.path).toContain('sort=attempts'));
  });
});

describe('admin settings', () => {
  it('shows every setting with its bounds and when a change applies', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    expect(await screen.findByLabelText(/Minutes to pay/)).toHaveValue(10);
    expect(screen.getByLabelText(/United Kingdom VAT/)).toHaveValue(20);
    expect(screen.getByLabelText(/Ireland VAT/)).toHaveValue(23);
    expect(screen.getByLabelText(/Days after payment/)).toHaveValue(30);
    expect(screen.getByLabelText(/Units per line/)).toHaveValue(99);
    expect(screen.getByLabelText(/Failure rate/)).toHaveValue(0);
    expect(screen.getByLabelText('Support email address')).toHaveValue(
      'support@fena-test-task.example',
    );
    expect(screen.getByText(/Between 1 and 60, whole numbers/)).toBeInTheDocument();
    // Frozen settings are told apart from live ones.
    expect(screen.getAllByText('New orders only')).toHaveLength(2);
    expect(screen.getAllByText('Applies right away')).toHaveLength(4);
    expect(screen.getAllByText(/keeps the value it was placed with/)).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('saves only what changed, all together, and shows what the server stored', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/settings': ok(settingsOf()),
        'PATCH /admin/settings': () =>
          ok(
            settingsOf({
              ...SETTING_DEFAULTS,
              orderExpiryMinutes: 25,
              vatRates: { GB: 20, IE: 12.5 },
            }),
          ),
      },
    });
    renderAt('/admin/settings');
    fireEvent.change(await screen.findByLabelText(/Minutes to pay/), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText(/Ireland VAT/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'PATCH')?.body).toEqual({
      orderExpiryMinutes: 25,
      vatRates: { GB: 20, IE: 12.5 },
    });
    await waitFor(() => expect(screen.getByLabelText(/Minutes to pay/)).toHaveValue(25));
  });

  it('rejects an out of bounds value with the field error, and sends nothing', async () => {
    const requests = mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    const input = await screen.findByLabelText(/Minutes to pay/);
    fireEvent.change(input, { target: { value: '61' } });
    fireEvent.change(screen.getByLabelText(/Failure rate/), { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Between 1 and 60/);
    expect(
      screen.getAllByText(/Too big/i, { selector: '[data-slot="field-error"]' }).at(0),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Failure rate/)).toBeInvalid();
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false);

    // Fixing a field clears its error.
    fireEvent.change(input, { target: { value: '30' } });
    expect(input).not.toBeInvalid();
  });

  it('shows the field error the server sends, next to the field', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/settings': ok(settingsOf()),
        'PATCH /admin/settings': {
          status: 400,
          body: {
            type: 'urn:fena-test-task:problem:validation-failed',
            title: 'Error',
            status: 400,
            detail: 'The request has invalid fields.',
            code: 'VALIDATION_FAILED',
            errors: [{ path: 'vatRates.GB', message: 'Too big: expected number to be <=100' }],
          },
        },
      },
    });
    renderAt('/admin/settings');
    fireEvent.change(await screen.findByLabelText(/United Kingdom VAT/), {
      target: { value: '50' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Too big: expected number to be <=100')).toBeInTheDocument();
    expect(screen.getByLabelText(/United Kingdom VAT/)).toBeInvalid();
    expect(screen.getByLabelText(/Ireland VAT/)).not.toBeInvalid();
  });

  it('discards edits', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    const input = await screen.findByLabelText(/Days after payment/);
    fireEvent.change(input, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(input).toHaveValue(30);
  });
});

describe('admin email templates', () => {
  it('lists every email type, with the allowed variables, which are required, and a live preview', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute({ refund_rejected: { isCustomized: true } }),
        'POST /admin/templates/test/preview': ok(previewOf()),
      },
    });
    renderAt('/admin/templates');

    const nav = await screen.findByRole('navigation', { name: 'Email types' });
    expect(within(nav).getAllByRole('link')).toHaveLength(EMAIL_TYPES.length);
    expect(within(nav).getByRole('link', { name: /Test email/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() =>
      expect(within(nav).getByRole('link', { name: /Refund rejected/ })).toHaveTextContent(
        'Edited',
      ),
    );

    expect(await screen.findByLabelText('Subject')).toHaveValue('Test email from Fena Test Task');
    const variables = screen.getByText('Variables').closest('[data-slot="card"]') as HTMLElement;
    expect(within(variables).getByText('{{name}}')).toBeInTheDocument();
    expect(within(variables).getByText('Required')).toBeInTheDocument();

    // The preview is the server's rendering of the sample data, shown as the HTML it returned.
    const preview = await screen.findByRole('region', { name: 'Email preview' });
    const frame = await within(preview).findByTitle('Email as the customer receives it');
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.getAttribute('srcdoc')).toContain('<strong>Ada Example</strong>');
    expect(within(preview).getByTestId('preview-subject')).toHaveTextContent(
      'Test email from Fena Test Task',
    );
  });

  it('sends the text being edited to the server preview, as the admin types', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute(),
        'POST /admin/templates/test/preview': (request) =>
          ok(
            previewOf({
              subject: (request.body as { subject: string }).subject,
              bodyHtml: '<p>live</p>',
            }),
          ),
      },
    });
    renderAt('/admin/templates');
    fireEvent.change(await screen.findByLabelText('Subject'), {
      target: { value: 'Hello {{name}}!' },
    });
    await waitFor(() =>
      expect(screen.getByTestId('preview-subject')).toHaveTextContent('Hello {{name}}!'),
    );
    const previews = requests.filter((r) => r.path === '/admin/templates/test/preview');
    expect(previews.at(-1)?.body).toMatchObject({ subject: 'Hello {{name}}!' });
  });

  it('blocks Save and names the problem when the text uses an undeclared variable or drops a required one', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute(),
        'POST /admin/templates/test/preview': (request) => {
          const body = (request.body as { bodyMarkdown: string }).bodyMarkdown;
          return ok(
            previewOf({
              issues: body.includes('{{ssn}}')
                ? [{ path: 'bodyMarkdown', message: 'Unknown variable {{ssn}} for test emails.' }]
                : [],
            }),
          );
        },
      },
    });
    renderAt('/admin/templates');
    const body = await screen.findByLabelText('Body (Markdown)');
    fireEvent.change(body, { target: { value: 'Hello {{name}} {{ssn}}' } });
    expect(
      await screen.findByText('Unknown variable {{ssn}} for test emails.'),
    ).toBeInTheDocument();
    expect(body).toBeInvalid();
    expect(screen.getByRole('button', { name: 'Save template' })).toBeDisabled();
    expect(screen.getByText('Fix the problems above to save.')).toBeInTheDocument();
  });

  it('saves the trimmed text and shows it saved', async () => {
    let stored = templateOf('test');
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': () =>
          ok({
            templates: EMAIL_TYPES.map((type) => (type === 'test' ? stored : templateOf(type))),
          }),
        'POST /admin/templates/test/preview': ok(previewOf()),
        'PUT /admin/templates/test': (request) => {
          stored = templateOf('test', {
            ...(request.body as object),
            isCustomized: true,
            updatedAt: at,
          });
          return ok({ template: stored });
        },
      },
    });
    renderAt('/admin/templates');
    fireEvent.change(await screen.findByLabelText('Subject'), {
      target: { value: '  Greetings {{name}}  ' },
    });
    const save = screen.getByRole('button', { name: 'Save template' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);

    await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true));
    expect(requests.find((r) => r.method === 'PUT')?.body).toEqual({
      subject: 'Greetings {{name}}',
      bodyMarkdown: EMAIL_TEMPLATE_DEFINITIONS.test.defaultBodyMarkdown.trim(),
    });
    expect(
      (await screen.findAllByText('Edited', { selector: '[data-slot="badge"]' })).at(0),
    ).toBeInTheDocument();
  });

  it('shows the field error the server sends when a save is refused', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute(),
        'POST /admin/templates/test/preview': ok(previewOf()),
        'PUT /admin/templates/test': {
          status: 400,
          body: {
            type: 'urn:fena-test-task:problem:validation-failed',
            title: 'Error',
            status: 400,
            detail: 'The test template is invalid.',
            code: 'VALIDATION_FAILED',
            errors: [{ path: 'subject', message: 'Unknown variable {{x}} for test emails.' }],
          },
        },
      },
    });
    renderAt('/admin/templates');
    fireEvent.change(await screen.findByLabelText('Subject'), { target: { value: 'Hi {{name}}' } });
    const save = screen.getByRole('button', { name: 'Save template' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    expect(await screen.findByText('Unknown variable {{x}} for test emails.')).toBeInTheDocument();
    expect(screen.getByLabelText('Subject')).toBeInvalid();
  });

  it('inserts a variable into the body where the cursor is', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute(),
        'POST /admin/templates/test/preview': ok(previewOf()),
      },
    });
    renderAt('/admin/templates');
    const body = (await screen.findByLabelText('Body (Markdown)')) as HTMLTextAreaElement;
    fireEvent.change(body, { target: { value: 'Hi ' } });
    body.setSelectionRange(3, 3);
    fireEvent.click(screen.getByRole('button', { name: 'Insert {{name}} into the body' }));
    expect(body.value).toBe('Hi {{name}}');
  });

  it('resets to the default after a confirmation', async () => {
    let customized = true;
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': () =>
          ok({
            templates: EMAIL_TYPES.map((type) =>
              templateOf(
                type,
                type === 'test' && customized
                  ? { isCustomized: true, subject: 'Custom', updatedAt: at }
                  : {},
              ),
            ),
          }),
        'POST /admin/templates/test/preview': ok(previewOf()),
        'POST /admin/templates/test/reset': () => {
          customized = false;
          return ok({ template: templateOf('test') });
        },
      },
    });
    renderAt('/admin/templates');
    await screen.findByDisplayValue('Custom');
    const trigger = screen.getByRole('button', { name: 'Reset to default' });
    const ask = () =>
      openConfirm(
        trigger,
        'Reset this template to the default?',
        'Keep my text',
        'Reset to default',
      );
    await cancelConfirm(await ask(), 'Keep my text');
    expect(requests.some((r) => r.path.endsWith('/reset'))).toBe(false);
    const dialog = await ask();
    expect(requests.some((r) => r.path.endsWith('/reset'))).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset to default' }));
    await waitFor(() =>
      expect(
        requests.some((r) => r.method === 'POST' && r.path === '/admin/templates/test/reset'),
      ).toBe(true),
    );
    expect(await screen.findByDisplayValue('Test email from Fena Test Task')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('has nothing to reset on a default template with no edits', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute(),
        'POST /admin/templates/test/preview': ok(previewOf()),
      },
    });
    renderAt('/admin/templates');
    await screen.findByLabelText('Subject');
    expect(screen.getByRole('button', { name: 'Reset to default' })).toBeDisabled();
  });

  it('opens the type named in the URL', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': templatesRoute(),
        'POST /admin/templates/refund_rejected/preview': ok(
          previewOf({ subject: 'Your refund request' }),
        ),
      },
    });
    renderAt('/admin/templates?type=refund_rejected');
    expect(await screen.findByLabelText('Subject')).toHaveValue(
      EMAIL_TEMPLATE_DEFINITIONS.refund_rejected.defaultSubject,
    );
    expect(screen.getByText('{{reason}}')).toBeInTheDocument();
  });
});
