const WINDOW_MS = 15 * 60_000;

/** Login link requests allowed per 15 minute window: 5 per email address and 20 per IP. */
export const LOGIN_LINK_LIMITS = {
  perEmail: { limit: 5, windowMs: WINDOW_MS },
  perIp: { limit: 20, windowMs: WINDOW_MS },
} as const;
