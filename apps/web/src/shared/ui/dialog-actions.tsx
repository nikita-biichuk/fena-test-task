import type { ComponentProps, ReactNode } from 'react';
import { Button } from '@/shared/ui/button';
import { DialogClose, DialogFooter } from '@/shared/ui/dialog';
import { DialogSubmit } from '@/shared/ui/dialog-submit';

interface DialogActionsProps extends ComponentProps<typeof DialogSubmit> {
  /** The text of the button that closes the dialog without acting. */
  cancelLabel?: ReactNode;
}

/** The footer of a dialog: a cancel button and the main button, which shows a spinner while it runs. */
export function DialogActions({
  cancelLabel = 'Cancel',
  children,
  ...submitProps
}: DialogActionsProps) {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline">
          {cancelLabel}
        </Button>
      </DialogClose>
      <DialogSubmit {...submitProps}>{children}</DialogSubmit>
    </DialogFooter>
  );
}
