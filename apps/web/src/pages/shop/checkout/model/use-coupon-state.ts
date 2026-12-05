import { useState } from 'react';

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
    drop: (reason: string | null = null) => {
      setCode(null);
      setError(reason);
    },
    refuse: setError,
    clearError: () => setError(null),
  };
}
