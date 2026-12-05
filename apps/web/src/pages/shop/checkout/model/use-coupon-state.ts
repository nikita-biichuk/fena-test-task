import { useState } from 'react';

/** The coupon the customer applied and the reason one was refused, with the ways to change them. */
export function useCouponState(initialCode: string | null) {
  const [code, setCode] = useState<string | null>(initialCode);
  const [error, setError] = useState<string | null>(null);

  return {
    code,
    error,
    apply: (appliedCode: string) => {
      setError(null);
      setCode(appliedCode);
    },
    /** Takes the coupon off, optionally saying why. */
    drop: (reason: string | null = null) => {
      setCode(null);
      setError(reason);
    },
    refuse: setError,
    clearError: () => setError(null),
  };
}
