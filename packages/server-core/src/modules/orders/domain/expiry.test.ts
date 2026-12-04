import { describe, expect, it } from 'vitest';
import { EXPIRY_JOB_MARGIN_MS, expiryDelayMs, expiryJobId } from './expiry';

describe('expiry job timing', () => {
  const now = new Date('2026-12-04T10:00:00.000Z');

  it('waits until expires_at plus the margin, by the database clock', () => {
    expect(expiryDelayMs(new Date('2026-12-04T10:10:00.000Z'), now)).toBe(
      600_000 + EXPIRY_JOB_MARGIN_MS,
    );
  });

  it('never waits a negative time for an order that is already due', () => {
    expect(expiryDelayMs(new Date('2026-12-04T09:00:00.000Z'), now)).toBe(EXPIRY_JOB_MARGIN_MS);
  });

  it('uses the order ID as the job ID, with no colon (BullMQ forbids one)', () => {
    const id = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';
    expect(expiryJobId(id)).toBe(id);
    expect(expiryJobId(id)).not.toContain(':');
  });
});
