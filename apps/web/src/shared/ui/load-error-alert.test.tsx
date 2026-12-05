import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api';
import { LoadErrorAlert } from './load-error-alert';

describe('LoadErrorAlert', () => {
  it('says what failed and retries on the button', () => {
    const retry = vi.fn();
    render(<LoadErrorAlert text="We could not load the orders." onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('We could not load the orders.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('fits a card as one row', () => {
    render(<LoadErrorAlert compact text="We could not load the activity." onRetry={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('We could not load the activity.');
  });

  it('says too many requests for a 429, not the page text', () => {
    const error = new ApiError(429, 'RATE_LIMITED', 'Too many', 3);
    render(
      <LoadErrorAlert text="We could not load the orders." error={error} onRetry={() => {}} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Too many requests/);
  });
});
