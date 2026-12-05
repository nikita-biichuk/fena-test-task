import { TimerOffIcon } from 'lucide-react';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useExpireCoupon } from '../api/expire-coupon-mutation';
import { couponErrorMessage } from '../model/messages';

/** Orders that already hold the coupon keep it. */
export function ExpireCouponDialog({ couponId, code }: { couponId: string; code: string }) {
  const expire = useExpireCoupon(couponId);
  const dialog = useMutationDialog(expire);

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button type="button" variant="outline" className="text-destructive">
          <TimerOffIcon aria-hidden="true" />
          Expire coupon
        </Button>
      }
      title={`Expire ${code} now?`}
      description="From now on nobody can use it on a new order. An order that already holds it keeps its discount. This cannot be undone, but you can create a new coupon."
      cancelLabel="Keep it active"
      confirmLabel="Expire now"
      pending={expire.isPending}
      onConfirm={() => expire.mutate(undefined, { onSuccess: dialog.close })}
    >
      {expire.isError ? <ErrorAlert>{couponErrorMessage(expire.error)}</ErrorAlert> : null}
    </ConfirmDialog>
  );
}
