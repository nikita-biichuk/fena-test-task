import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScrollFade } from './scroll-fade';

// jsdom does no layout, so the sizes a browser would measure are written onto the element.
function measure(element: HTMLElement, sizes: { scrollWidth: number; clientWidth: number }) {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: sizes.scrollWidth });
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: sizes.clientWidth });
}

function scrollTo(element: HTMLElement, left: number) {
  element.scrollLeft = left;
  act(() => {
    fireEvent.scroll(element);
  });
}

describe('ScrollFade', () => {
  it('fades the edge that has more content and turns the fade off at the end of the scroll', () => {
    const { container } = render(
      <ScrollFade label="Orders, scrolls sideways">
        <div>wide</div>
      </ScrollFade>,
    );
    const area = container.firstElementChild as HTMLElement;
    measure(area, { scrollWidth: 900, clientWidth: 300 });

    scrollTo(area, 0);
    expect(area).toHaveAttribute('data-fade-end');
    expect(area).not.toHaveAttribute('data-fade-start');

    scrollTo(area, 300);
    expect(area).toHaveAttribute('data-fade-start');
    expect(area).toHaveAttribute('data-fade-end');

    scrollTo(area, 600);
    expect(area).toHaveAttribute('data-fade-start');
    expect(area).not.toHaveAttribute('data-fade-end');
  });

  it('is a named, keyboard focusable region only while there is something to scroll to', () => {
    const { container } = render(
      <ScrollFade label="Orders, scrolls sideways">
        <div>wide</div>
      </ScrollFade>,
    );
    const area = container.firstElementChild as HTMLElement;
    expect(screen.queryByRole('region')).not.toBeInTheDocument();

    measure(area, { scrollWidth: 900, clientWidth: 300 });
    scrollTo(area, 0);
    expect(screen.getByRole('region', { name: 'Orders, scrolls sideways' })).toHaveAttribute(
      'tabindex',
      '0',
    );

    measure(area, { scrollWidth: 300, clientWidth: 300 });
    scrollTo(area, 0);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(area).not.toHaveAttribute('data-fade-end');
  });
});
