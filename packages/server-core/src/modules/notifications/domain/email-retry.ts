/** Attempts an email gets: with the schedule below they span about two hours. */
export const EMAIL_MAX_ATTEMPTS = 10;

/**
 * A login link is useless once it expires (15 minutes), so it stops after the attempts that
 * fit in that time and the person asks for a new one.
 */
export const LOGIN_LINK_MAX_ATTEMPTS = 5;

export const EMAIL_RETRY_BASE_MS = 30_000;

/** Long enough to ride out a mail outage of a few hours, short enough that a fix is noticed soon. */
export const EMAIL_RETRY_CAP_MS = 30 * 60_000;

/** 30 s, 1, 2, 4, 8, 16 minutes, then 30 minutes between attempts; `attemptsMade` is 1 after the first failure. */
export function cappedExponentialDelayMs(
  attemptsMade: number,
  baseMs: number = EMAIL_RETRY_BASE_MS,
  capMs: number = EMAIL_RETRY_CAP_MS,
): number {
  return Math.min(baseMs * 2 ** Math.max(attemptsMade - 1, 0), capMs);
}
