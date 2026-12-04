import { render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { createTestRouter } from './router';

function renderAt(path: string) {
  return render(<RouterProvider router={createTestRouter([path])} />);
}

describe('app routes', () => {
  it('shows the storefront layout at /', () => {
    const { container } = renderAt('/');
    expect(container.querySelector('[data-layout="storefront"]')).toBeInTheDocument();
    expect(container.querySelector('[data-layout="admin"]')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/priced in your currency/i);
  });

  it('shows the admin layout at /admin', () => {
    const { container } = renderAt('/admin');
    expect(container.querySelector('[data-layout="admin"]')).toBeInTheDocument();
    expect(container.querySelector('[data-layout="storefront"]')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Admin dashboard');
  });

  it('shows a not found page for an unknown path', () => {
    renderAt('/does-not-exist');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found');
  });

  it('shows a not found page for an unknown path under /admin', () => {
    renderAt('/admin/unknown');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found');
  });

  it('renders a shadcn button', () => {
    renderAt('/');
    expect(document.querySelector('[data-slot="button"]')).toBeInTheDocument();
  });
});
