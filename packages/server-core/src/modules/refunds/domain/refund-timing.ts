/** Name of the job that processes one refund. */
export const REFUND_JOB_NAME = 'process';

/** How often the sweeper looks for refunds stuck in `processing`. */
export const REFUND_SWEEPER_INTERVAL_MS = 30_000;

/**
 * A refund that has been `processing` this long (database clock) has lost its job or its worker:
 * the normal job finishes in milliseconds. The sweeper puts such a refund back on the queue.
 */
export const REFUND_STUCK_AFTER_SECONDS = 60;

/** The most refunds one sweeper run puts back on the queue. The next run takes the rest. */
export const REFUND_SWEEPER_BATCH_SIZE = 100;

/**
 * The ID of the job of one attempt of one refund. A retry (a new attempt) gets a new ID, and
 * adding the same attempt twice (the job and the sweeper) is a no-op while the first is queued.
 * BullMQ job IDs cannot contain a colon.
 */
export function refundJobId(refundId: string, attempt: number): string {
  return `refund-${refundId}-${attempt}`;
}
