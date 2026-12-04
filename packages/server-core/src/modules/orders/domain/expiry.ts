/** Name of the delayed expiry job of an order. */
export const ORDER_EXPIRY_JOB_NAME = 'expire';

/**
 * The delayed job waits a little past `expires_at`. The job's clock is the app server's and the
 * deadline is the database's, so without a margin a job could wake a few milliseconds early and
 * find the order not due yet. The sweeper would catch it, but a margin makes that rare.
 */
export const EXPIRY_JOB_MARGIN_MS = 250;

/** How often the sweeper looks for orders whose delayed job was lost. */
export const EXPIRY_SWEEPER_INTERVAL_MS = 60_000;

/** The most orders one sweeper run expires. The next run takes the rest. */
export const EXPIRY_SWEEPER_BATCH_SIZE = 200;

/** The ID of an order's delayed expiry job: the order ID, so adding it twice is a no-op. */
export function expiryJobId(orderId: string): string {
  return orderId;
}

/**
 * Milliseconds the expiry job should wait. Both times come from the database clock (the order's
 * `expires_at` and `now()` read together), so a wrong app server clock cannot move the deadline.
 */
export function expiryDelayMs(expiresAt: Date, databaseNow: Date): number {
  return Math.max(0, expiresAt.getTime() - databaseNow.getTime()) + EXPIRY_JOB_MARGIN_MS;
}
