import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2Icon, TriangleAlertIcon, Undo2Icon } from 'lucide-react';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { orderKeys, type Order } from '@/entities/order';
import { RefundStatusBadge, refundQueries, type CustomerRefund } from '@/entities/refund';
import { useSessionUser } from '@/entities/session';
import { isApiError } from '@/shared/api';
import { routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Separator } from '@/shared/ui/separator';
import { Skeleton } from '@/shared/ui/skeleton';
import { useRequestRefund } from '../api/request-refund-mutation';
import { refundErrorMessage } from '../model/messages';

interface RefundPanelProps {
  order: Order;
}

/** What the customer is told about a refund that is on its way or done. */
function refundNote(refund: CustomerRefund): string {
  switch (refund.status) {
    case 'requested':
      return 'We received your request. A member of our team will look at it, and you hear from us by email if it is rejected or once the money is on its way back.';
    case 'approved':
      return 'Your request was approved. The refund is being prepared.';
    case 'processing':
      return 'We are sending the money back. This page updates by itself.';
    case 'refunded':
      return 'The full amount was refunded. A confirmation was emailed to you.';
    case 'rejected':
      return 'Your request was not approved.';
  }
}

/** A divider above the refund part of the payment card, drawn only when there is a refund part. */
function Section({ children }: { children: ReactNode }) {
  return (
    <>
      <Separator />
      {children}
    </>
  );
}

/**
 * The refund side of a paid (or refunded) order, for the logged in customer who owns it. A paid
 * order with no open refund offers "Request a refund" behind a confirmation. Otherwise it shows
 * the refund's status ("Refund requested", approved, processing, refunded, or rejected with the
 * reason, and then a new request is possible). A guest is told to log in. The page polls while
 * the refund is on its way.
 */
export function RefundPanel({ order }: RefundPanelProps) {
  const { status: sessionStatus, user } = useSessionUser();
  const isCustomer = user?.kind === 'customer';
  const refund = useQuery({ ...refundQueries.forOrder(order.id), enabled: isCustomer });
  const request = useRequestRefund(order.id);
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();
  const refundStatus = refund.data?.refund?.status;

  // The refund finished while the order still reads "paid": read the order again, so the payment
  // card and the refund badge agree without a reload.
  useEffect(() => {
    if (refundStatus === 'refunded' && order.status !== 'refunded') {
      void queryClient.invalidateQueries({ queryKey: orderKeys.detail(order.id) });
    }
  }, [refundStatus, order.status, order.id, queryClient]);

  if (sessionStatus === 'loading') return null;
  if (!isCustomer) {
    return order.status === 'paid' && sessionStatus === 'ready' ? (
      <Section>
        <p className="text-sm text-muted-foreground">
          Need a refund? Refunds are requested from your account.{' '}
          <NavLink
            to={routePaths.login}
            className="rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Log in
          </NavLink>{' '}
          with the email of this order.
        </p>
      </Section>
    ) : null;
  }
  // The order belongs to someone else (a customer opened another customer's private link).
  if (isApiError(refund.error, 'NOT_FOUND')) return null;

  if (refund.isPending) {
    return (
      <Section>
        <Skeleton aria-busy="true" aria-label="Loading the refund" className="h-16 w-full" />
      </Section>
    );
  }
  if (refund.isError) {
    return (
      <Section>
        <p className="text-sm text-muted-foreground">
          We could not load the refund status.{' '}
          <button
            type="button"
            onClick={() => void refund.refetch()}
            className="rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Try again
          </button>
        </p>
      </Section>
    );
  }

  const current = refund.data.refund;
  const canRequest = order.status === 'paid' && (current === null || current.status === 'rejected');
  const total = formatMoney(order.totalMinor, order.currency);

  // Nothing to say about an order that is neither refundable nor has a refund.
  if (current === null && !canRequest) return null;

  return (
    <Section>
      <div className="flex flex-col gap-3">
        {current ? (
          <div className="flex flex-col gap-2" role="status" aria-label="Refund status">
            <div className="flex flex-wrap items-center gap-2">
              <RefundStatusBadge status={current.status} />
              <span className="text-sm text-muted-foreground tabular-nums">
                {formatMoney(current.amountMinor, current.currency)} · requested{' '}
                {formatDateTime(current.requestedAt)}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{refundNote(current)}</p>
            {current.status === 'rejected' && current.rejectionReason ? (
              <p className="rounded-lg bg-muted p-3 text-sm">
                <span className="font-medium">Reason: </span>
                {current.rejectionReason}
              </p>
            ) : null}
          </div>
        ) : null}

        {canRequest ? (
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() => {
                request.reset();
                setConfirming(true);
              }}
            >
              <Undo2Icon aria-hidden="true" />
              {current ? 'Request a refund again' : 'Request a refund'}
            </Button>
            {current === null ? (
              <p className="text-sm text-muted-foreground">
                You can ask for the full amount back for a limited time after paying.
              </p>
            ) : null}
          </div>
        ) : null}

        <Dialog open={confirming} onOpenChange={setConfirming}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Request a full refund?</DialogTitle>
              <DialogDescription>
                You are asking for the full {total} of this order back. We review every request, and
                the order stays as it is until the refund is approved and completed. Refunds are not
                partial.
              </DialogDescription>
            </DialogHeader>
            {request.isError ? (
              <Alert variant="destructive" role="alert">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription>{refundErrorMessage(request.error)}</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {request.isError ? 'Close' : 'Cancel'}
                </Button>
              </DialogClose>
              <Button
                type="button"
                disabled={request.isPending}
                onClick={() =>
                  request.mutate(undefined, {
                    onSuccess: () => setConfirming(false),
                  })
                }
              >
                {request.isPending ? (
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                ) : null}
                Request refund
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Section>
  );
}
