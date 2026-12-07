import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserTimeZone, localDay } from './browser-zone';

describe('browserTimeZone', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is the zone the browser reports', () => {
    expect(browserTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it('falls back to UTC when the browser reports none', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
      () => ({ resolvedOptions: () => ({ timeZone: '' }) }) as Intl.DateTimeFormat,
    );
    expect(browserTimeZone()).toBe('UTC');
  });
});

describe('localDay', () => {
  it('writes the local calendar day with a zero padded month and day', () => {
    expect(localDay(new Date(2026, 2, 5, 23, 59))).toBe('2026-03-05');
    expect(localDay(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });
});
