import { describe, expect, it } from 'vitest';
import { inputToMinor, minorToInput } from './price-input';

describe('price input', () => {
  it('shows minor units as a price with two decimals', () => {
    expect(minorToInput(1250)).toBe('12.50');
    expect(minorToInput(5)).toBe('0.05');
    expect(minorToInput(undefined)).toBe('');
  });

  it('reads a price into whole minor units without float errors', () => {
    expect(inputToMinor('12.50')).toBe(1250);
    expect(inputToMinor('12.5')).toBe(1250);
    expect(inputToMinor('12')).toBe(1200);
    expect(inputToMinor('0.07')).toBe(7);
    expect(inputToMinor('19.99')).toBe(1999);
    expect(inputToMinor(' 3 ')).toBe(300);
  });

  it('reads an empty input as no price, and refuses anything that is not a price', () => {
    expect(inputToMinor('')).toBeNull();
    expect(inputToMinor('   ')).toBeNull();
    for (const bad of ['-1', '1.234', 'abc', '1,50', '£5', '1e3', '.5']) {
      expect(inputToMinor(bad), bad).toBeUndefined();
    }
  });
});
