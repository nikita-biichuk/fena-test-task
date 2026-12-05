import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, renderAt } from './test-api';

describe('the staff sign in (AC-17)', () => {
  it('has its own wording, a lock and a note that sign in is logged', async () => {
    mockApi();
    renderAt('/admin/login');
    expect(await screen.findByRole('heading', { level: 1, name: 'Admin login' })).toBeVisible();
    expect(screen.getByText('Staff sign in')).toBeInTheDocument();
    expect(screen.getByText('Staff only')).toBeInTheDocument();
    expect(screen.getByText(/Every sign in to this console is logged/)).toBeInTheDocument();
  });

  it('says "Staff sign in" at every width, not only in the wide panel', async () => {
    mockApi();
    renderAt('/admin/login');
    await screen.findByRole('heading', { level: 1, name: 'Admin login' });
    // jsdom ignores the stylesheet, so a class that hides the text below a breakpoint is the signal.
    expect(screen.getByText('Staff sign in').closest('.hidden')).toBeNull();
    expect(screen.getByText(/for the people who run the shop/).closest('.hidden')).not.toBeNull();
  });

  it('has no shop header, cart or customer link', async () => {
    mockApi();
    renderAt('/admin/login');
    await screen.findByRole('heading', { level: 1, name: 'Admin login' });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/Cart/)).toBeNull();
    expect(document.querySelector('[data-layout="storefront"]')).toBeNull();
  });

  it('keeps the customer login free of the staff wording', async () => {
    mockApi();
    renderAt('/login');
    await screen.findByRole('heading', { level: 1, name: 'Log in' });
    expect(screen.queryByText('Staff sign in')).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to the shop' })).toBeInTheDocument();
  });
});
