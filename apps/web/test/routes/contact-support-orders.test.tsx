import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { orderReference, type OrderListResponse, type OrderSummary } from '@fena-test-task/shared';
import { CUSTOMER, mockApi, ok, renderAt, type RecordedRequest } from '../helpers/api';
import { productListOf } from '../helpers/shop-fixtures';

const SHOP = ok(productListOf('GB', { products: [] }));
const PAGE_SIZE = 20;
const TOTAL = 45;

/** Order `n` of 1..TOTAL: a bigger number is a newer order, and every number starts its own reference. */
const orderOf = (n: number): OrderSummary => ({
  id: `${n.toString(16).padStart(8, '0')}-aaaa-4bbb-8ccc-111122223333`,
  status: 'paid',
  currency: 'GBP',
  totalMinor: 1000 + n,
  itemCount: 1,
  createdAt: new Date(Date.UTC(2026, 10, 1, 0, n)).toISOString(),
  expiresAt: new Date(Date.UTC(2026, 10, 1, 0, n + 10)).toISOString(),
});

const WALNUT = new Set([3, 17, 40]);

/** A server that searches, pages by cursor and answers newest first, as `GET /orders` does. */
function ordersServer(request: RecordedRequest) {
  const query = new URL(request.path, 'http://api.test').searchParams;
  const search = (query.get('search') ?? '').toLowerCase();
  const all = Array.from({ length: TOTAL }, (_, index) => TOTAL - index)
    .filter(
      (n) =>
        search === '' ||
        orderReference(orderOf(n).id).toLowerCase().startsWith(search) ||
        (WALNUT.has(n) && 'walnut desk'.includes(search)),
    )
    .map(orderOf);
  const from = Number(query.get('cursor')?.replace('after-', '') ?? 0);
  const items = all.slice(from, from + PAGE_SIZE);
  const more = from + PAGE_SIZE < all.length;
  return ok({
    items,
    nextCursor: more ? `after-${from + PAGE_SIZE}` : null,
    prevCursor: null,
  } satisfies OrderListResponse);
}

const listRequests = (requests: RecordedRequest[]) =>
  requests.filter((request) => /^\/orders(\?|$)/.test(request.path));

const account = {
  user: CUSTOMER,
  routes: { 'GET /products?*': SHOP, 'GET /orders': ordersServer, 'GET /orders?*': ordersServer },
};

const empty = ok({ items: [], nextCursor: null, prevCursor: null });

async function openPicker() {
  fireEvent.click(await screen.findByRole('button', { name: 'Contact support' }));
  const dialog = await screen.findByRole('dialog', { name: 'Contact support' });
  const trigger = within(dialog).getByRole('combobox', { name: 'Order (optional)' });
  fireEvent.click(trigger);
  const search = await screen.findByRole('combobox', { name: 'Your orders' });
  return { dialog, trigger, search, list: await screen.findByRole('listbox', { name: 'Orders' }) };
}

/** Puts the list's scroll position near its end (or not), which jsdom has no layout to do. */
function scrollList(list: HTMLElement, top: number) {
  Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 600 });
  Object.defineProperty(list, 'clientHeight', { configurable: true, value: 288 });
  list.scrollTop = top;
  fireEvent.scroll(list);
}

const labels = () => screen.getAllByRole('option').map((option) => option.textContent ?? '');

describe('the order combobox', () => {
  it('opens a labelled search box and lists the first page newest first, with No order on top', async () => {
    const requests = mockApi(account);
    renderAt('/');
    const { search } = await openPicker();
    await screen.findByText(/Order 0000002D/);
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute('placeholder', 'Search by order number or product');
    const shown = labels();
    expect(shown).toHaveLength(PAGE_SIZE + 1);
    expect(shown[0]).toBe('No order');
    expect(shown[1]).toContain('Order 0000002D');
    expect(shown[PAGE_SIZE]).toContain('Order 0000001A');
    expect(listRequests(requests)).toHaveLength(1);
  });

  it('shows a loading row while the first page loads', async () => {
    mockApi({ ...account, routes: { ...account.routes, 'GET /orders': { pending: true } } });
    renderAt('/');
    await openPicker();
    expect(await screen.findByText('Loading orders')).toBeInTheDocument();
    expect(screen.queryByText(/No orders match/)).not.toBeInTheDocument();
  });

  it('loads the next page when the list is scrolled to its end, and stops at the last one', async () => {
    const requests = mockApi(account);
    renderAt('/');
    const { list } = await openPicker();
    await screen.findByText(/Order 0000002D/);

    scrollList(list, 10);
    expect(listRequests(requests)).toHaveLength(1);

    scrollList(list, 312);
    await screen.findByText(/Order 00000011/);
    expect(labels()).toHaveLength(2 * PAGE_SIZE + 1);
    expect(listRequests(requests).map((request) => request.path)).toEqual([
      '/orders',
      '/orders?cursor=after-20',
    ]);

    scrollList(list, 312);
    await screen.findByText(/Order 00000001,/);
    expect(labels()).toHaveLength(TOTAL + 1);
    scrollList(list, 312);
    expect(listRequests(requests)).toHaveLength(3);
  });

  it('shows a loading row while a later page loads', async () => {
    mockApi({
      ...account,
      routes: {
        ...account.routes,
        'GET /orders?*': { pending: true },
      },
    });
    renderAt('/');
    const { list } = await openPicker();
    await screen.findByText(/Order 0000002D/);
    scrollList(list, 312);
    expect(await screen.findByText('Loading orders')).toBeInTheDocument();
    expect(labels()).toHaveLength(PAGE_SIZE + 1);
  });

  it('asks the server to search, after a pause, and shows exactly what it answers', async () => {
    const requests = mockApi({
      ...account,
      routes: {
        ...account.routes,
        'GET /orders?*': ok({
          items: [orderOf(40), orderOf(3)],
          nextCursor: null,
          prevCursor: null,
        }),
      },
    });
    renderAt('/');
    const { search } = await openPicker();
    await screen.findByText(/Order 0000002D/);

    fireEvent.change(search, { target: { value: 'd' } });
    fireEvent.change(search, { target: { value: 'desk' } });
    await waitFor(() => expect(labels()).toHaveLength(2));
    expect(labels()[0]).toContain('Order 00000028');
    expect(labels()[1]).toContain('Order 00000003');
    // Nothing is filtered here: no order name contains the text, and both rows stay.
    expect(listRequests(requests).map((request) => request.path)).toEqual([
      '/orders',
      '/orders?search=desk',
    ]);
    // The choice to clear the order is not among search results.
    expect(screen.queryByRole('option', { name: 'No order' })).not.toBeInTheDocument();
  });

  it('says so when nothing matches, and offers the whole list again once the text is cleared', async () => {
    mockApi({
      ...account,
      routes: {
        ...account.routes,
        'GET /orders?*': empty,
      },
    });
    renderAt('/');
    const { search } = await openPicker();
    await screen.findByText(/Order 0000002D/);
    fireEvent.change(search, { target: { value: 'nothing' } });
    expect(await screen.findByText('No orders match “nothing”.')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    fireEvent.change(search, { target: { value: '' } });
    await screen.findByText(/Order 0000002D/);
    expect(labels()[0]).toBe('No order');
  });

  it('says a customer without orders has none', async () => {
    mockApi({ ...account, routes: { ...account.routes, 'GET /orders': empty } });
    renderAt('/');
    await openPicker();
    expect(await screen.findByText('You have no orders yet.')).toBeInTheDocument();
  });

  it('picks with the keyboard, keeps the pick shown after the list changes, and sends it', async () => {
    const requests = mockApi({
      ...account,
      routes: { ...account.routes, 'POST /tickets': ok({ reference: 'T-00000001' }) },
    });
    renderAt('/');
    const { dialog, trigger, search } = await openPicker();
    await screen.findByText(/Order 0000002D/);
    fireEvent.change(search, { target: { value: '00000003' } });
    await waitFor(() => expect(labels()).toHaveLength(1));
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });

    await waitFor(() => expect(trigger).toHaveTextContent('Order 00000003'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.change(within(dialog).getByLabelText('Subject'), { target: { value: 'Hello' } });
    fireEvent.change(within(dialog).getByLabelText('Message'), { target: { value: 'There' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    await within(dialog).findByText(/T-00000001/);
    expect(requests.find((request) => request.path === '/tickets')?.body).toMatchObject({
      orderId: orderOf(3).id,
    });
  });

  it('marks the chosen order, and No order clears it', async () => {
    mockApi(account);
    renderAt('/');
    const { trigger } = await openPicker();
    fireEvent.click(await screen.findByRole('option', { name: /Order 0000002C/ }));
    expect(trigger).toHaveTextContent('Order 0000002C');

    fireEvent.click(trigger);
    expect(await screen.findByRole('option', { name: /Order 0000002C/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    fireEvent.click(screen.getByRole('option', { name: 'No order' }));
    expect(trigger).toHaveTextContent('No order');
  });

  it('closes on Escape without closing the form, and starts the next opening with no search', async () => {
    mockApi(account);
    renderAt('/');
    const { dialog, trigger, search } = await openPicker();
    fireEvent.change(search, { target: { value: 'abc' } });
    fireEvent.keyDown(search, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(dialog).toBeInTheDocument();
    fireEvent.click(trigger);
    expect(await screen.findByRole('combobox', { name: 'Your orders' })).toHaveValue('');
  });

  it('is not offered to a guest', async () => {
    mockApi({ routes: { 'GET /products?*': SHOP } });
    renderAt('/');
    fireEvent.click(await screen.findByRole('button', { name: 'Contact support' }));
    const dialog = await screen.findByRole('dialog', { name: 'Contact support' });
    expect(within(dialog).queryByLabelText('Order (optional)')).not.toBeInTheDocument();
  });
});
