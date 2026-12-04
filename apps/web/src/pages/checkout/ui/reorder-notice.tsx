import { RotateCcwIcon } from 'lucide-react';
import type { ReorderResponse } from '@/entities/order';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { reorderChangeMessage } from '../model/reorder-messages';

interface ReorderNoticeProps {
  reorder: ReorderResponse;
}

/** Tells the customer their cart came from an expired order, and what had to change. */
export function ReorderNotice({ reorder }: ReorderNoticeProps) {
  return (
    <Alert role="status">
      <RotateCcwIcon aria-hidden="true" />
      <AlertTitle>We refilled your cart from your expired order</AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        <p>
          Prices are worked out again below, so they can differ from last time. Check them before
          you place the order.
        </p>
        {reorder.changes.length > 0 ? (
          <ul className="list-disc pl-5">
            {reorder.changes.map((change, index) => (
              <li key={`${change.kind}-${index}`}>{reorderChangeMessage(change)}</li>
            ))}
          </ul>
        ) : null}
        {reorder.couponCode ? <p>Coupon {reorder.couponCode} is applied again.</p> : null}
      </AlertDescription>
    </Alert>
  );
}
