import { describe, expect, it } from 'vitest';
import { buildLoginLink } from './login-link';

describe('buildLoginLink', () => {
  it('puts the token in the fragment, so it never reaches a server log or a Referer header', () => {
    const link = buildLoginLink('http://localhost:5173', 'customer', 'tok_123');
    expect(link).toBe('http://localhost:5173/login/verify#token=tok_123');
    expect(new URL(link).search).toBe('');
  });

  it('points admins to their own page and keeps the redirect target in the query', () => {
    const link = buildLoginLink('https://shop.test', 'admin', 'tok', '/admin/orders?x=1');
    expect(link).toBe(
      'https://shop.test/admin/login/verify?next=%2Fadmin%2Forders%3Fx%3D1#token=tok',
    );
  });
});
