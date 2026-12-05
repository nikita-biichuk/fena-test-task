import { describe, expect, it } from 'vitest';
import { orderTokenFromHash } from './order-token';

describe('orderTokenFromHash', () => {
  it('reads the token of the fragment', () => {
    expect(orderTokenFromHash('#token=abc_DEF-123')).toBe('abc_DEF-123');
  });

  it('gives nothing for a missing or empty token', () => {
    expect(orderTokenFromHash('')).toBeUndefined();
    expect(orderTokenFromHash('#')).toBeUndefined();
    expect(orderTokenFromHash('#token=')).toBeUndefined();
    expect(orderTokenFromHash('#other=1')).toBeUndefined();
  });
});
