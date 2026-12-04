import { describe, expect, it } from 'vitest';
import { DEFAULT_EMAIL_JOB_OPTIONS } from './email-job';

describe('email job options', () => {
  it('retries a few times with exponential backoff and keeps no failed job in the queue', () => {
    expect(DEFAULT_EMAIL_JOB_OPTIONS.attempts).toBeGreaterThan(1);
    expect(DEFAULT_EMAIL_JOB_OPTIONS.backoff).toEqual({ type: 'exponential', delay: 5000 });
    expect(DEFAULT_EMAIL_JOB_OPTIONS.removeOnFail).toBe(true);
  });
});
