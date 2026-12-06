import { describe, expect, it } from 'vitest';
import { orderingRefusal } from './ordering';

describe('orderingRefusal', () => {
  it('lets an active account order', () => {
    expect(orderingRefusal('active')).toBeNull();
  });

  it('refuses a suspended account', () => {
    expect(orderingRefusal('suspended')).toBe('suspended');
  });

  it('refuses a deleted account', () => {
    expect(orderingRefusal('deleted')).toBe('deleted');
  });
});
