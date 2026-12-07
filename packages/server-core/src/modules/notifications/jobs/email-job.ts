import type { JobsOptions } from 'bullmq';
import type { EmailType } from '@fena-test-task/shared';
import {
  EMAIL_MAX_ATTEMPTS,
  EMAIL_RETRY_BASE_MS,
  LOGIN_LINK_MAX_ATTEMPTS,
  cappedExponentialDelayMs,
} from '../domain/email-retry';

/** Tests override it to go fast. */
export const EMAIL_JOB_OPTIONS = Symbol('EMAIL_JOB_OPTIONS');

/** Backoff type the email worker answers itself (BullMQ's own exponential has no cap). */
export const CAPPED_EXPONENTIAL_BACKOFF = 'capped-exponential';

/** Retries: up to 10 attempts, doubling from 30 seconds to at most 30 minutes between them. */
export const DEFAULT_EMAIL_JOB_OPTIONS: JobsOptions = {
  attempts: EMAIL_MAX_ATTEMPTS,
  backoff: { type: CAPPED_EXPONENTIAL_BACKOFF, delay: EMAIL_RETRY_BASE_MS },
  removeOnComplete: true,
  // The outbox row and the dead letter queue hold the record of a failure, not the failed job.
  removeOnFail: true,
};

/** The worker's answer for `CAPPED_EXPONENTIAL_BACKOFF`. */
export function emailBackoffStrategy(attemptsMade: number): number {
  return cappedExponentialDelayMs(attemptsMade);
}

/** A login link gives up early; every other email uses the base options as they are. */
export function jobOptionsFor(type: EmailType, base: JobsOptions): JobsOptions {
  if (type !== 'magic_link') return base;
  return { ...base, attempts: Math.min(base.attempts ?? 1, LOGIN_LINK_MAX_ATTEMPTS) };
}

/** How long BullMQ waits before the next attempt of a job with these options, in milliseconds. */
export function retryDelayMs(backoff: JobsOptions['backoff'], attemptsMade: number): number {
  if (backoff === undefined) return 0;
  if (typeof backoff === 'number') return backoff;
  const delay = backoff.delay ?? 0;
  switch (backoff.type) {
    case 'fixed':
      return delay;
    case 'exponential':
      return delay * 2 ** Math.max(attemptsMade - 1, 0);
    default:
      return emailBackoffStrategy(attemptsMade);
  }
}

export interface EmailJobData {
  outboxId: string;
  requestId?: string;
}

/** No email content, only what is needed to find the row. */
export interface DeadLetterData {
  outboxId: string;
  error: string;
  attempts: number;
  requestId?: string;
}
