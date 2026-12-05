import type { ComponentProps, ReactNode } from 'react';
import { Button } from '@/shared/ui/button';
import { DialogClose, DialogFooter } from '@/shared/ui/dialog';
import { DialogSubmit } from '@/shared/ui/dialog-submit';

interface DialogActionsProps extends ComponentProps<typeof DialogSubmit> {
  cancelLabel?: ReactNode;
}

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
