import { describe, expect, it } from 'vitest';
import { orderReference } from './order-reference';

describe('orderReference', () => {
  it('shortens an order ID', () => {
    expect(orderReference('3f2a9c1b-aaaa-bbbb-cccc-111122223333')).toBe('3F2A9C1B');
  });
});
