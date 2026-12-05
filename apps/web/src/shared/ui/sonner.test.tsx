import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
});
