import { describe, expect, it } from 'vitest';
import { formatRate } from './format-rate';

describe('formatRate', () => {
  it('shows a ratio as a percentage with at most one decimal', () => {
    expect(formatRate(0.75)).toBe('75%');
    expect(formatRate(1 / 3)).toBe('33.3%');
    expect(formatRate(0)).toBe('0%');
    expect(formatRate(1)).toBe('100%');
    expect(formatRate(2 / 3)).toBe('66.7%');
  });

  it('shows a dash when there is nothing to divide by', () => {
    expect(formatRate(null)).toBe('—');
  });
});
