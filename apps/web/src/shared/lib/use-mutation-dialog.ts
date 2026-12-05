import { useState } from 'react';

/**
 * The open state of a dialog that runs one mutation. Closing it (Cancel, Escape, a click outside,
 * or `close` after a success) forgets the last result, so the next opening starts without an old
 * error. Pass `onClosed` to reset anything else the dialog holds, such as a typed reason.
 */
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
