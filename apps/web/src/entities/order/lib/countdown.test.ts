import { describe, expect, it } from 'vitest';
import { formatCountdown, orderReference, remainingMs } from './countdown';

describe('remainingMs', () => {
  const expiresAt = '2026-12-04T10:10:00.000Z';
  const serverTime = '2026-12-04T10:00:00.000Z';

  it('counts down from the server time, not the browser clock', () => {
    // The browser clock is an hour ahead, which makes no difference.
    const receivedAt = Date.parse(serverTime) + 3_600_000;
    expect(remainingMs(expiresAt, serverTime, receivedAt, receivedAt)).toBe(600_000);
    expect(remainingMs(expiresAt, serverTime, receivedAt, receivedAt + 30_000)).toBe(570_000);
  });

  it('never goes below zero', () => {
    const receivedAt = Date.parse(serverTime);
    expect(remainingMs(expiresAt, serverTime, receivedAt, receivedAt + 900_000)).toBe(0);
  });
});

describe('formatCountdown and orderReference', () => {
  it('formats minutes and seconds, rounding up', () => {
    expect(formatCountdown(600_000)).toBe('10:00');
    expect(formatCountdown(61_000)).toBe('01:01');
    expect(formatCountdown(1)).toBe('00:01');
    expect(formatCountdown(0)).toBe('00:00');
  });

  it('shortens an order ID', () => {
    expect(orderReference('3f2a9c1b-aaaa-bbbb-cccc-111122223333')).toBe('3F2A9C1B');
  });
});
