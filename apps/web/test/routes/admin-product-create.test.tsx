import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdminProduct, AdminProductListResponse } from '@fena-test-task/shared';
import { ADMIN, mockApi, ok, problem, renderAt } from '../helpers/api';

const created = (overrides: Partial<AdminProduct> = {}): AdminProduct => ({
  id: 'pr9',
  name: 'Desk Lamp',
  shortDescription: 'A lamp.',
  category: null,
  icon: 'lamp',
  priceList: { gbpMinor: 2500 },
  inStock: 4,
  allowSellingWhenOutOfStock: false,
  heldByPendingOrders: 0,
  updatedAt: '2026-12-04T10:00:00.000Z',
  ...overrides,
});
const emptyPage = ok({
  items: [],
  nextCursor: null,
  prevCursor: null,
} satisfies AdminProductListResponse);

// jsdom does not turn Enter on a button into a click as browsers do, so a keydown nothing has
// cancelled is followed by that click.
function pressEnter(element: HTMLElement) {
  if (fireEvent.keyDown(element, { key: 'Enter' })) fireEvent.click(element);
}

async function openCreateDialog() {
  fireEvent.click(await screen.findByRole('button', { name: 'New product' }));
  return screen.findByRole('dialog', { name: 'New product' });
}

function fillBasics(dialog: HTMLElement) {
  fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Desk Lamp' } });
  fireEvent.change(within(dialog).getByLabelText('Description'), { target: { value: 'A lamp.' } });
  fireEvent.change(within(dialog).getByLabelText('Price in GBP (£)'), { target: { value: '25' } });
  fireEvent.change(within(dialog).getByLabelText('Stock available now'), {
    target: { value: '4' },
  });
}

describe('admin create product and icon picker', () => {
  it('creates a product with the picked icon and sends prices in minor units', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': emptyPage,
        'POST /admin/products': { status: 201, body: { product: created() } },
      },
    });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fillBasics(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: category icon' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Floor lamp' }));
    expect(within(dialog).getByRole('button', { name: 'Icon: Floor lamp' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create product' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.find((request) => request.method === 'POST')?.body).toEqual({
      name: 'Desk Lamp',
      shortDescription: 'A lamp.',
      category: null,
      icon: 'lamp',
      priceList: { gbpMinor: 2500, eurMinor: null },
      inStock: 4,
      allowSellingWhenOutOfStock: false,
    });
  });

  it('shows the name field error for a name that exists, and keeps the dialog open', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': emptyPage,
        'POST /admin/products': problem(409, 'PRODUCT_NAME_TAKEN', 'taken'),
      },
    });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fillBasics(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create product' }));
    expect(
      await within(dialog).findByText('Another product already has this name.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toBeInvalid();
    expect(screen.getByRole('dialog', { name: 'New product' })).toBeInTheDocument();
  });

  it('drops the name taken error once the name is changed', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': emptyPage,
        'POST /admin/products': problem(409, 'PRODUCT_NAME_TAKEN', 'taken'),
      },
    });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fillBasics(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create product' }));
    await within(dialog).findByText('Another product already has this name.');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Desk Lamp 2' } });
    await waitFor(() =>
      expect(
        within(dialog).queryByText('Another product already has this name.'),
      ).not.toBeInTheDocument(),
    );
    expect(within(dialog).getByLabelText('Name')).toBeValid();
  });

  it('asks for a name, a description and one price before sending anything', async () => {
    const requests = mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyPage } });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create product' }));
    expect(
      await within(dialog).findByText('A product needs a price in at least one currency.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toBeInvalid();
    expect(within(dialog).getByLabelText('Description')).toBeInvalid();
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
  });

  it('searches the icons by name, and says so when nothing matches', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyPage } });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: category icon' }));
    const search = await screen.findByRole('searchbox', { name: 'Search icons' });
    fireEvent.change(search, { target: { value: 'lamp' } });
    expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))).toEqual([
      'Floor lamp',
      'Desk lamp',
    ]);
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('No icon matches');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    fireEvent.change(search, { target: { value: 'sofa' } });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps the status region mounted while the search finds icons, so a change is announced', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyPage } });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: category icon' }));
    const status = await screen.findByRole('status');
    expect(status).toBeEmptyDOMElement();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search icons' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('No icon matches');
  });

  it('closes the picker when the icon that is already chosen is activated again', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyPage } });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: category icon' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Sofa' }));
    expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: Sofa' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Sofa' }));
    await waitFor(() =>
      expect(screen.queryByRole('searchbox', { name: 'Search icons' })).toBeNull(),
    );
    expect(within(dialog).getByRole('button', { name: 'Icon: Sofa' })).toBeInTheDocument();
  });

  it('names an icon in a tooltip on hover and on keyboard focus', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyPage } });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: category icon' }));
    fireEvent.pointerMove(await screen.findByRole('radio', { name: 'Sofa' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Sofa');
    fireEvent.pointerLeave(screen.getByRole('radio', { name: 'Sofa' }));
    screen.getByRole('radio', { name: 'Armchair' }).focus();
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Armchair'));
  });

  it('can be used from the keyboard: arrows move between icons and Enter picks one', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyPage } });
    renderAt('/admin/products');
    const dialog = await openCreateDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: category icon' }));
    const first = await screen.findByRole('radio', { name: 'Armchair' });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    const second = screen.getByRole('radio', { name: 'Sofa' });
    await waitFor(() => expect(second).toHaveFocus());
    pressEnter(second);
    expect(within(dialog).getByRole('button', { name: 'Icon: Sofa' })).toBeInTheDocument();
  });

  it('shows the icon in the list, and clears it back to the category icon on edit', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': ok({
          items: [created({ name: 'Desk Lamp', category: 'furniture' })],
          nextCursor: null,
          prevCursor: null,
        } satisfies AdminProductListResponse),
        'PATCH /admin/products/pr9': ok({ product: created({ icon: null }) }),
      },
    });
    renderAt('/admin/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Desk Lamp' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Desk Lamp' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Icon: Floor lamp' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use the category icon' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({ icon: null });
  });
});
