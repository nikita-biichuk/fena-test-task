import type { JobsOptions } from 'bullmq';

/** Injection token of the options every email job is added with. Tests override it to go fast. */
export const EMAIL_JOB_OPTIONS = Symbol('EMAIL_JOB_OPTIONS');

/** Retries: 5 attempts, waiting 5, 10, 20 and 40 seconds between them. */
export const DEFAULT_EMAIL_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: true,
  // The outbox row and the dead letter queue hold the record of a failure, not the failed job.
  removeOnFail: true,
};

/** Data of an email job: the row to send and the request that caused it. */
export interface EmailJobData {
  outboxId: string;
  requestId?: string;
}

/** Data of a dead letter queue entry. No email content, only what is needed to find the row. */
export interface DeadLetterData {
  outboxId: string;
  error: string;
  attempts: number;
  requestId?: string;
}

/** How long a row may sit in `queued` before the relay queues it again. */
export const OUTBOX_STUCK_AFTER_MS = 5 * 60_000;

/** How often the relay looks for pending rows. */
export const OUTBOX_RELAY_INTERVAL_MS = 3000;

/** How many pending rows one relay run moves to the queue. */
export const OUTBOX_RELAY_BATCH_SIZE = 100;
