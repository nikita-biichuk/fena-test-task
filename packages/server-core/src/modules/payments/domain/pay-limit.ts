/** Pay requests allowed per order per minute. Over it: 429 as problem details. */
export const PAY_LIMIT = { limit: 10, windowMs: 60_000 } as const;
