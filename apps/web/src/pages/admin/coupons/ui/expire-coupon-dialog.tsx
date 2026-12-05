import { TimerOffIcon } from 'lucide-react';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { DialogActions } from '@/shared/ui/dialog-actions';
import { useExpireCoupon } from '../api/expire-coupon-mutation';
import { couponErrorMessage } from '../model/messages';

/** Orders that already hold the coupon keep it. */
export function ExpireCouponDialog({ couponId, code }: { couponId: string; code: string }) {
  const expire = useExpireCoupon(couponId);
  const dialog = useMutationDialog(expire);

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="text-destructive hover:text-destructive">
          <TimerOffIcon aria-hidden="true" />
          Expire coupon
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Expire {code} now?</DialogTitle>
          <DialogDescription>
            From now on nobody can use it on a new order. An order that already holds it keeps its
            discount. This cannot be undone, but you can create a new coupon.
          </DialogDescription>
        </DialogHeader>
        {expire.isError ? <ErrorAlert>{couponErrorMessage(expire.error)}</ErrorAlert> : null}
        <DialogActions
          cancelLabel="Keep it active"
          type="button"
          variant="destructive"
          pending={expire.isPending}
          onClick={() => expire.mutate(undefined, { onSuccess: dialog.close })}
        >
          Expire now
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
