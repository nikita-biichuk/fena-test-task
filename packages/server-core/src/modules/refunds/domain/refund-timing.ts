export const REFUND_JOB_NAME = 'process';

export const REFUND_SWEEPER_INTERVAL_MS = 30_000;

/**
 * The normal job finishes in milliseconds, so a refund still `processing` after this long (database
 * clock) has lost its job or its worker.
 */
export const REFUND_STUCK_AFTER_SECONDS = 60;

export const REFUND_SWEEPER_BATCH_SIZE = 100;

/**
 * A retry gets a new ID, and adding the same attempt twice (the job and the sweeper) is a no-op
 * while the first is queued. BullMQ job IDs cannot contain a colon.
 */
export function refundJobId(refundId: string, attempt: number): string {
  return `refund-${refundId}-${attempt}`;
}
