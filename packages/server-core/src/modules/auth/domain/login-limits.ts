const WINDOW_MS = 15 * 60_000;

export const LOGIN_LINK_LIMITS = {
  perEmail: { limit: 5, windowMs: WINDOW_MS },
  perIp: { limit: 20, windowMs: WINDOW_MS },
} as const;

/**
 * Answering no sooner than this, known account or not, keeps the response time from telling the two
 * apart. Well above the slowest normal run of the known path.
 */
export const LOGIN_LINK_MIN_DURATION_MS = 400;
