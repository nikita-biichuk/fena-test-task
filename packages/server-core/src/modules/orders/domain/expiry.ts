export const ORDER_EXPIRY_JOB_NAME = 'expire';

// The job's clock is the app server's and the deadline is the database's, so without a margin a job
// could wake a few milliseconds early and find the order not due yet. The sweeper would catch it,
// but a margin makes that rare.
export const EXPIRY_JOB_MARGIN_MS = 250;

export const EXPIRY_SWEEPER_INTERVAL_MS = 60_000;

export const EXPIRY_SWEEPER_BATCH_SIZE = 200;

/** The order ID, so adding it twice is a no-op. */
export function expiryJobId(orderId: string): string {
  return orderId;
}

/**
 * Both times come from the database clock, so a wrong app server clock cannot move the deadline.
 */
export function expiryDelayMs(expiresAt: Date, databaseNow: Date): number {
  return Math.max(0, expiresAt.getTime() - databaseNow.getTime()) + EXPIRY_JOB_MARGIN_MS;
}
