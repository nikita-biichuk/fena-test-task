import { describe, expect, it } from 'vitest';
import {
  EMAIL_MAX_ATTEMPTS,
  EMAIL_RETRY_CAP_MS,
  LOGIN_LINK_MAX_ATTEMPTS,
  cappedExponentialDelayMs,
} from './email-retry';

const MINUTE = 60_000;

describe('cappedExponentialDelayMs', () => {
  it('doubles from the base and stops at the cap', () => {
    const delays = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => cappedExponentialDelayMs(n));
    expect(delays).toEqual([
      30_000,
      MINUTE,
      2 * MINUTE,
      4 * MINUTE,
      8 * MINUTE,
      16 * MINUTE,
      EMAIL_RETRY_CAP_MS,
      EMAIL_RETRY_CAP_MS,
      EMAIL_RETRY_CAP_MS,
    ]);
  });

  it('keeps every attempt of an email within a few hours', () => {
    const waits = Array.from({ length: EMAIL_MAX_ATTEMPTS - 1 }, (_, i) =>
      cappedExponentialDelayMs(i + 1),
    );
    const total = waits.reduce((sum, wait) => sum + wait, 0);
    expect(total).toBeGreaterThan(60 * MINUTE);
    expect(total).toBeLessThan(4 * 60 * MINUTE);
  });

  it('gives a login link up before it would expire', () => {
    const waits = Array.from({ length: LOGIN_LINK_MAX_ATTEMPTS - 1 }, (_, i) =>
      cappedExponentialDelayMs(i + 1),
    );
    expect(waits.reduce((sum, wait) => sum + wait, 0)).toBeLessThanOrEqual(15 * MINUTE);
  });

  it('never returns less than the base for an odd attempt count', () => {
    expect(cappedExponentialDelayMs(0)).toBe(30_000);
  });
});
