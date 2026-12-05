import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toaster, toast } from './sonner';

describe('Toaster', () => {
  it('announces a toast in a polite live region, with rich colors', async () => {
    render(<Toaster />);
    act(() => {
      toast.success('Settings saved', { description: 'Nothing else to do.' });
    });
    const message = await screen.findByText('Settings saved');
    expect(message.closest('[aria-live="polite"]')).toBeInTheDocument();
    const item = message.closest('[data-sonner-toast]');
    expect(item).toHaveAttribute('data-rich-colors', 'true');
    expect(item).toHaveAttribute('data-type', 'success');
    expect(screen.getByRole('button', { name: 'Close toast' })).toBeInTheDocument();
  });

  it('colors every kind from the theme tokens, not from literal colors', async () => {
    render(<Toaster />);
    act(() => {
      toast.error('Could not save');
    });
    await screen.findByText('Could not save');
    const style = document.querySelector('[data-sonner-toaster]')?.getAttribute('style');
    for (const kind of ['success', 'error', 'warning', 'info']) {
      expect(style).toMatch(new RegExp(`--${kind}-bg: var\\(--[a-z-]+\\)`));
      expect(style).toMatch(new RegExp(`--${kind}-text: var\\(--[a-z-]+-foreground\\)`));
    }
    expect(style).not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  describe('how long a toast stays', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('lets a success go after a short while but keeps an error until it is closed', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      render(<Toaster />);
      act(() => {
        toast.success('Saved it');
        toast.error('Could not save it');
      });
      expect(await screen.findByText('Saved it')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(screen.queryByText('Saved it')).not.toBeInTheDocument();
      expect(screen.getByText('Could not save it')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
      expect(screen.getByText('Could not save it')).toBeInTheDocument();
    });

    it('lets a caller still give an error its own timeout', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      render(<Toaster />);
      act(() => {
        toast.error('Gone soon', { duration: 1000 });
      });
      expect(await screen.findByText('Gone soon')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(screen.queryByText('Gone soon')).not.toBeInTheDocument();
    });
  });
});
