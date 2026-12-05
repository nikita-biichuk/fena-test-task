const WINDOW_MS = 15 * 60_000;

export const LOGIN_LINK_LIMITS = {
  perEmail: { limit: 5, windowMs: WINDOW_MS },
  perIp: { limit: 20, windowMs: WINDOW_MS },
} as const;

// Well above the slowest normal run of the known path, so
// response time cannot tell a known account from an unknown one.
export const LOGIN_LINK_MIN_DURATION_MS = 400;
