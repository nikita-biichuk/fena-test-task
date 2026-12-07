import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdminCustomer, AdminCustomerListResponse } from '@fena-test-task/shared';
import { chooseOption, openConfirm } from '../helpers/controls';
import { customerRow } from '../helpers/admin-rows';
import { ADMIN, mockApi, ok, problem, renderAt, type FakeResponse } from '../helpers/api';

const at = '2026-12-04T10:00:00.000Z';

const page = (items: AdminCustomer[]): FakeResponse =>
  ok({ items, nextCursor: null, prevCursor: null } satisfies AdminCustomerListResponse);

describe('admin customers: status, suspension and deletion', () => {
  it('shows the status as a badge with the reason, filters by it and makes a deleted account read only', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': page([
          customerRow(),
          customerRow({
            id: 'c2',
            name: 'Ada Lovelace',
            email: 'ada@example.com',
            status: 'suspended',
            suspensionReason: 'Chargeback pending',
            suspendedAt: at,
          }),
          customerRow({
            id: 'c3',
            name: 'Deleted customer',
            email: 'deleted-c3@deleted.invalid',
            status: 'deleted',
          }),
        ]),
      },
    });
    renderAt('/admin/customers');
    const table = await screen.findByRole('table', { name: 'Customers' });
    expect(within(table).getByText('Active')).toBeInTheDocument();
    expect(within(table).getByText('Suspended')).toBeInTheDocument();
    expect(within(table).getByText('Chargeback pending')).toBeInTheDocument();
    expect(within(table).getByText('Deleted')).toBeInTheDocument();
    expect(within(table).getByText('Deleted customer')).toBeInTheDocument();

    expect(
      within(table).getByRole('button', { name: 'Suspend Grace Thompson' }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole('button', { name: 'Unsuspend Ada Lovelace' }),
    ).toBeInTheDocument();
    expect(within(table).queryByRole('button', { name: /Suspend Ada/ })).toBeNull();
    expect(within(table).getByText('Read only')).toBeInTheDocument();
    expect(
      within(table).queryByRole('button', {
        name: /^(Edit|Suspend|Unsuspend|Delete) Deleted customer/,
      }),
    ).toBeNull();

    await chooseOption('Status', 'Suspended');
    await waitFor(() => {
      const last = [...requests].reverse().find((r) => r.path.startsWith('/admin/customers?'));
      expect(new URLSearchParams(last?.path.split('?')[1]).get('status')).toBe('suspended');
    });
  });

  it('suspends after a confirm that needs a reason, then reads the list again', async () => {
    let customers = [customerRow()];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': () => page(customers),
        'POST /admin/customers/c1/suspend': (request) => {
          customers = [
            customerRow({
              status: 'suspended',
              suspensionReason: (request.body as { reason: string }).reason,
              suspendedAt: at,
            }),
          ];
          return ok({ customer: customers[0] });
        },
      },
    });
    renderAt('/admin/customers');
    const dialog = await openConfirm(
      await screen.findByRole('button', { name: 'Suspend Grace Thompson' }),
      'Suspend Grace Thompson?',
      'Cancel',
      'Suspend account',
    );
    const confirm = within(dialog).getByRole('button', { name: 'Suspend account' });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Reason'), {
      target: { value: '  Fraud review ' },
    });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(
      requests.find((request) => request.method === 'POST' && request.path.endsWith('/suspend'))
        ?.body,
    ).toEqual({
      reason: 'Fraud review',
    });
    expect(await screen.findByText('Customer suspended')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Unsuspend Grace Thompson' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Fraud review')).toBeInTheDocument();
  });

  it('tells the row actions apart: Edit and More stay neutral, Suspend is yellow and Delete red', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/customers?*': page([customerRow()]) } });
    renderAt('/admin/customers');
    const variantOf = async (name: string) =>
      (await screen.findByRole('button', { name })).getAttribute('data-variant');
    expect(await variantOf('Edit Grace Thompson')).toBe('outline');
    expect(await variantOf('More actions for Grace Thompson')).toBe('outline');
    expect(await variantOf('Suspend Grace Thompson')).toBe('warning-soft');
    expect(await variantOf('Delete Grace Thompson')).toBe('destructive-soft');
  });

  it('shows Unsuspend in green on a suspended account', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': page([
          customerRow({ status: 'suspended', suspensionReason: 'Fraud review', suspendedAt: at }),
        ]),
      },
    });
    renderAt('/admin/customers');
    expect(await screen.findByRole('button', { name: 'Unsuspend Grace Thompson' })).toHaveAttribute(
      'data-variant',
      'success-soft',
    );
  });

  it('lifts a suspension after a confirm that is not destructive', async () => {
    let customers = [
      customerRow({ status: 'suspended', suspensionReason: 'Fraud review', suspendedAt: at }),
    ];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': () => page(customers),
        'POST /admin/customers/c1/unsuspend': () => {
          customers = [customerRow()];
          return ok({ customer: customers[0] });
        },
      },
    });
    renderAt('/admin/customers');
    fireEvent.click(await screen.findByRole('button', { name: 'Unsuspend Grace Thompson' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Lift the suspension of Grace Thompson?',
    });
    expect(within(dialog).getByText('Suspended for: Fraud review')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    const confirm = within(dialog).getByRole('button', { name: 'Lift suspension' });
    expect(confirm).toHaveAttribute('data-variant', 'default');
    fireEvent.click(confirm);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(requests.some((request) => request.path === '/admin/customers/c1/unsuspend')).toBe(true);
    expect(
      await screen.findByRole('button', { name: 'Suspend Grace Thompson' }),
    ).toBeInTheDocument();
  });

  it('deletes after a destructive confirm, and explains a refusal inside the dialog', async () => {
    const answers: FakeResponse[] = [
      problem(409, 'CUSTOMER_HAS_PENDING_ORDER', 'pending'),
      problem(409, 'CUSTOMER_HAS_OPEN_REFUND', 'refund'),
      ok({
        customer: customerRow({ name: 'Deleted customer', status: 'deleted' }),
      }),
    ];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': page([customerRow()]),
        'DELETE /admin/customers/c1': () => answers.shift() as FakeResponse,
      },
    });
    renderAt('/admin/customers');
    const dialog = await openConfirm(
      await screen.findByRole('button', { name: 'Delete Grace Thompson' }),
      'Delete Grace Thompson?',
      'Cancel',
      'Delete account',
    );
    const confirm = within(dialog).getByRole('button', { name: 'Delete account' });
    fireEvent.click(confirm);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'an order waiting for payment',
    );
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'refund for this customer is still open',
      ),
    );
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(requests.filter((request) => request.method === 'DELETE')).toHaveLength(3);
    expect(await screen.findByText('Customer deleted')).toBeInTheDocument();
  });
});
