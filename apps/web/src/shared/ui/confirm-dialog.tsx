import { useState, type ReactNode, type RefObject } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog';
import { Spinner } from '@/shared/ui/spinner';

interface ConfirmDialogProps {
  /** Left out when the dialog is opened from elsewhere, such as a menu item, through `open`. */
  trigger?: ReactNode;
  /** Where focus goes on close when there is no trigger; the item that opened the dialog is gone. */
  returnFocusRef?: RefObject<HTMLElement | null>;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: ReactNode;
  cancelLabel?: ReactNode;
  onConfirm: () => void;
  /** The confirm button waits and shows a spinner; the dialog cannot be closed meanwhile. */
  pending?: boolean;
  confirmDisabled?: boolean;
  /** `destructive` unless the action only changes a state (lifting a suspension). */
  confirmVariant?: 'destructive' | 'default';
  /** Closes the dialog on confirm; without it the caller closes it once the work succeeded. */
  closesOnConfirm?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Extra content between the text and the buttons, such as a reason field or an error. */
  children?: ReactNode;
}

/** Asks before a destructive action: Cancel has focus first, the confirm button is solid destructive unless `confirmVariant` says otherwise. */
export function ConfirmDialog({
  trigger,
  returnFocusRef,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  pending = false,
  confirmDisabled = false,
  confirmVariant = 'destructive',
  closesOnConfirm = false,
  open,
  onOpenChange,
  children,
}: ConfirmDialogProps) {
  const [ownOpen, setOwnOpen] = useState(false);

  // The result of a running request is shown in the dialog, so closing it would lose it.
  function change(next: boolean) {
    if (!next && pending) return;
    setOwnOpen(next);
    onOpenChange?.(next);
  }

  return (
    <AlertDialog open={open ?? ownOpen} onOpenChange={change}>
      {trigger ? <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger> : null}
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          if (!returnFocusRef) return;
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={confirmVariant}
            disabled={confirmDisabled || pending}
            aria-busy={pending}
            onClick={(event) => {
              if (!closesOnConfirm) event.preventDefault();
              onConfirm();
            }}
          >
            {pending ? <Spinner /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
