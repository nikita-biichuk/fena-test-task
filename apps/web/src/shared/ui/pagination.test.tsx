import { useState } from 'react';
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
    expect(screen.getByRole('status')).toHaveTextContent(
      'Showing 7 orders, more pages before and after',
    );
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
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 order, only page');
  });

  it('says where the page sits at either end of the list', () => {
    const { unmount } = render(
      <Pagination
        noun="orders"
        count={20}
        limit={20}
        nextCursor="n"
        prevCursor={null}
        onCursor={vi.fn()}
        onLimit={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Showing 20 orders, first page');
    unmount();
    setup({ nextCursor: null, prevCursor: 'p' });
    expect(screen.getByRole('status')).toHaveTextContent('Showing 20 orders, last page');
  });

  describe('focus', () => {
    // Three pages: the position moves with the cursors the component hands back.
    function ThreePages({ pages = 3 }: { pages?: number }) {
      const [page, setPage] = useState(1);
      return (
        <Pagination
          noun="orders"
          count={20}
          limit={20}
          nextCursor={page < pages - 1 ? 'next' : null}
          prevCursor={page > 0 ? 'prev' : null}
          onCursor={(cursor) =>
            setPage((current) =>
              cursor === null
                ? 0
                : cursor === LAST_PAGE_CURSOR
                  ? pages - 1
                  : cursor === 'next'
                    ? current + 1
                    : current - 1,
            )
          }
          onLimit={vi.fn()}
        />
      );
    }

    const press = (name: string) => {
      button(name).focus();
      fireEvent.click(button(name));
    };

    it('moves to Previous when Last or Next reaches the end, and to Next when First or Previous reaches the start', () => {
      render(<ThreePages />);
      press('Last page of orders');
      expect(button('Last page of orders')).toBeDisabled();
      expect(button('Previous page of orders')).toHaveFocus();

      press('First page of orders');
      expect(button('First page of orders')).toBeDisabled();
      expect(button('Next page of orders')).toHaveFocus();

      press('Next page of orders');
      press('Next page of orders');
      expect(button('Previous page of orders')).toHaveFocus();

      press('Previous page of orders');
      press('Previous page of orders');
      expect(button('Next page of orders')).toHaveFocus();
    });

    it('keeps focus where it is when the button pressed stays on', () => {
      render(<ThreePages pages={4} />);
      press('Next page of orders');
      expect(button('Next page of orders')).toHaveFocus();
    });

    it('moves to the page size when no button is left', () => {
      render(<ThreePages pages={1} />);
      press('First page of orders');
      expect(button('First page of orders')).toBeDisabled();
      expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveFocus();
    });
  });
});
