interface CheckoutLimit {
  limit: number;
  windowMs: number;
}

const MINUTE_MS = 60_000;

// The email lookup is the strict one (10 a minute): it is the only place a stranger can ask "does
// this email have an account?". A guest quote or order also names an email, so it can tell too; the
// same budget is charged whenever that email turns out to be unknown, and a looser budget bounds
// probing for emails that do exist.
export const CHECKOUT_LIMITS = {
  lookup: { limit: 10, windowMs: MINUTE_MS },
  quote: { limit: 60, windowMs: MINUTE_MS },
  place: { limit: 20, windowMs: MINUTE_MS },
} as const satisfies Record<string, CheckoutLimit>;

export type CheckoutStep = keyof typeof CHECKOUT_LIMITS;
