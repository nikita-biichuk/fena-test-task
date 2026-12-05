import { TimerOffIcon, TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { DialogSubmit } from '@/shared/ui/dialog-submit';
import { useExpireCoupon } from '../api/expire-coupon-mutation';
import { couponErrorMessage } from '../model/messages';

/** Expire a coupon now, after a confirmation. Orders that already hold it keep it. */
export function ExpireCouponDialog({ couponId, code }: { couponId: string; code: string }) {
  const expire = useExpireCoupon(couponId);
  const dialog = useMutationDialog(expire);

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button type="button" variant="destructive">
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
        {expire.isError ? (
          <Alert variant="destructive" role="alert">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>{couponErrorMessage(expire.error)}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Keep it active
            </Button>
          </DialogClose>
          <DialogSubmit
            type="button"
            variant="destructive"
            pending={expire.isPending}
            onClick={() => expire.mutate(undefined, { onSuccess: dialog.close })}
          >
            Expire now
          </DialogSubmit>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
