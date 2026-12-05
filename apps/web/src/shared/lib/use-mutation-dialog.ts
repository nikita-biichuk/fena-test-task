import { useState } from 'react';

/** Dialog open state that forgets the mutation result on close. */
export function useMutationDialog(mutation: { reset: () => void }, onClosed?: () => void) {
  const [open, setOpen] = useState(false);

  function change(next: boolean) {
    setOpen(next);
    if (!next) {
      mutation.reset();
      onClosed?.();
    }
  }

  return { open, change, close: () => change(false) };
}
