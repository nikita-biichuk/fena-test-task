import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EMAIL_JOB_OPTIONS,
  emailBackoffStrategy,
  jobOptionsFor,
  retryDelayMs,
} from './email-job';

describe('email job options', () => {
  it('retries for hours with a capped exponential backoff and keeps no failed job in the queue', () => {
    expect(DEFAULT_EMAIL_JOB_OPTIONS.attempts).toBe(10);
    expect(DEFAULT_EMAIL_JOB_OPTIONS.backoff).toEqual({
      type: 'capped-exponential',
      delay: 30_000,
    });
    expect(DEFAULT_EMAIL_JOB_OPTIONS.removeOnFail).toBe(true);
    expect(emailBackoffStrategy(1)).toBe(30_000);
    expect(emailBackoffStrategy(20)).toBe(30 * 60_000);
  });

  it('gives a login link fewer attempts, and never more than the base allows', () => {
    expect(jobOptionsFor('magic_link', DEFAULT_EMAIL_JOB_OPTIONS).attempts).toBe(5);
    expect(jobOptionsFor('magic_link', { attempts: 3 }).attempts).toBe(3);
    expect(jobOptionsFor('order_confirmation', DEFAULT_EMAIL_JOB_OPTIONS)).toBe(
      DEFAULT_EMAIL_JOB_OPTIONS,
    );
  });

  it('reads the wait before the next attempt from any backoff a job can carry', () => {
    expect(retryDelayMs(undefined, 1)).toBe(0);
    expect(retryDelayMs(250, 3)).toBe(250);
    expect(retryDelayMs({ type: 'fixed', delay: 50 }, 3)).toBe(50);
    expect(retryDelayMs({ type: 'exponential', delay: 50 }, 3)).toBe(200);
    expect(retryDelayMs(DEFAULT_EMAIL_JOB_OPTIONS.backoff, 2)).toBe(60_000);
  });
});
