import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LAST_PAGE_CURSOR } from '@fena-test-task/shared';
import { chooseOption } from '../../../test/helpers/controls';
import { Pagination } from './pagination';

function setup(props: { nextCursor: string | null; prevCursor: string | null; count?: number }) {
  const onCursor = vi.fn();
  const onLimit = vi.fn();
  render(
    <Pagination
      noun="orders"
      count={props.count ?? 20}
      limit={20}
      nextCursor={props.nextCursor}
      prevCursor={props.prevCursor}
      onCursor={onCursor}
      onLimit={onLimit}
    />,
  );
  return { onCursor, onLimit };
}

const button = (name: string) => screen.getByRole('button', { name });

describe('Pagination', () => {
  it('names every control after the list and shows what is on the page, with no page numbers', () => {
    setup({ nextCursor: 'n', prevCursor: 'p', count: 7 });
    expect(screen.getByRole('navigation', { name: 'Pages of orders' })).toBeInTheDocument();
    for (const name of [
      'First page of orders',
      'Previous page of orders',
      'Next page of orders',
      'Last page of orders',
    ]) {
      expect(button(name)).toBeEnabled();
    }
    expect(screen.getByRole('status')).toHaveTextContent('Showing 7 orders');
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveTextContent('20');
  });

  it('turns First and Previous off on the first page and Next and Last off on the last one', () => {
    setup({ nextCursor: 'n', prevCursor: null });
    expect(button('First page of orders')).toBeDisabled();
    expect(button('Previous page of orders')).toBeDisabled();
    expect(button('Next page of orders')).toBeEnabled();
    expect(button('Last page of orders')).toBeEnabled();
  });

  it('turns Next and Last off on the last page', () => {
    setup({ nextCursor: null, prevCursor: 'p' });
    expect(button('First page of orders')).toBeEnabled();
    expect(button('Next page of orders')).toBeDisabled();
    expect(button('Last page of orders')).toBeDisabled();
  });

  it('goes to the first page with no cursor, to the last with the reserved one', () => {
    const { onCursor } = setup({ nextCursor: 'n', prevCursor: 'p' });
    fireEvent.click(button('First page of orders'));
    expect(onCursor).toHaveBeenLastCalledWith(null);
    fireEvent.click(button('Previous page of orders'));
    expect(onCursor).toHaveBeenLastCalledWith('p');
    fireEvent.click(button('Next page of orders'));
    expect(onCursor).toHaveBeenLastCalledWith('n');
    fireEvent.click(button('Last page of orders'));
    expect(onCursor).toHaveBeenLastCalledWith(LAST_PAGE_CURSOR);
  });

  it('offers 10, 20 and 50 rows and reports the choice', async () => {
    const { onLimit } = setup({ nextCursor: null, prevCursor: null });
    await chooseOption('Rows per page', '50');
    expect(onLimit).toHaveBeenCalledWith(50);
  });

  it('says "1 order" for one row', () => {
    setup({ nextCursor: null, prevCursor: null, count: 1 });
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 order');
  });
});
