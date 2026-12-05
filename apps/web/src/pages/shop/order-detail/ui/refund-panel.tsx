import { useEffect, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Undo2Icon } from 'lucide-react';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { orderKeys, type Order } from '@/entities/order';
import { refundQueries } from '@/entities/refund';
import { useSessionUser } from '@/entities/session';
import { isApiError } from '@/shared/api';
import { routePaths } from '@/shared/config';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { Separator } from '@/shared/ui/separator';
import { Skeleton } from '@/shared/ui/skeleton';
import { useRequestRefund } from '../api/request-refund-mutation';
import { RefundSummary } from './refund-summary';
import { RequestRefundDialog } from './request-refund-dialog';

interface RefundPanelProps {
  order: Order;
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
  const dialog = useMutationDialog(request);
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
        {current ? <RefundSummary refund={current} /> : null}

        {canRequest ? (
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() => dialog.change(true)}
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

        <RequestRefundDialog
          open={dialog.open}
          onOpenChange={dialog.change}
          onConfirm={() => request.mutate(undefined, { onSuccess: dialog.close })}
          pending={request.isPending}
          failure={request.isError ? { error: request.error } : null}
          total={total}
        />
      </div>
    </Section>
  );
}
