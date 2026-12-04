import { describe, expect, it } from 'vitest';
import { destinationAfterLogin, loginUrl, safeNext } from './destination';

describe('destinationAfterLogin', () => {
  it('sends a customer to their own page, and to account info otherwise', () => {
    expect(destinationAfterLogin('customer', '/account/info')).toBe('/account/info');
    expect(destinationAfterLogin('customer', '/products')).toBe('/products');
    expect(destinationAfterLogin('customer', undefined)).toBe('/account/info');
  });

  it('never lands a customer in the admin area, even when next points there', () => {
    expect(destinationAfterLogin('customer', '/admin/x')).toBe('/account/info');
    expect(destinationAfterLogin('customer', '/admin')).toBe('/account/info');
  });

  it('lands an admin on next only inside /admin, else on /admin', () => {
    expect(destinationAfterLogin('admin', '/admin/orders')).toBe('/admin/orders');
    expect(destinationAfterLogin('admin', '/account/info')).toBe('/admin');
    expect(destinationAfterLogin('admin', '/')).toBe('/admin');
  });

  it('counts /admin as admin but /administrator as an ordinary path', () => {
    expect(destinationAfterLogin('admin', '/admin')).toBe('/admin');
    expect(destinationAfterLogin('admin', '/administrator')).toBe('/admin');
    expect(destinationAfterLogin('customer', '/administrator')).toBe('/administrator');
  });

  it('falls back to each kind home for an unsafe next', () => {
    for (const unsafe of ['//evil.test', 'https://evil.test/x', '', null]) {
      expect(destinationAfterLogin('customer', unsafe)).toBe('/account/info');
      expect(destinationAfterLogin('admin', unsafe)).toBe('/admin');
    }
  });
});

describe('safeNext and loginUrl', () => {
  it('drops a next outside the site', () => {
    expect(safeNext('//evil.test')).toBeUndefined();
    expect(safeNext('/account/info')).toBe('/account/info');
  });

  it('puts a safe next on the login URL of each kind and omits an unsafe one', () => {
    expect(loginUrl('customer', '/account/info')).toBe('/login?next=%2Faccount%2Finfo');
    expect(loginUrl('admin', '/admin/orders')).toBe('/admin/login?next=%2Fadmin%2Forders');
    expect(loginUrl('customer', '//evil.test')).toBe('/login');
    expect(loginUrl('admin')).toBe('/admin/login');
  });
});
