import { useState } from 'react';
import { Undo2Icon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { RefundStatusBadge, refundQueries, type CustomerRefund } from '@/entities/refund';
import { orderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import { CustomerListPage } from '@/shared/ui/customer-list-page';
import { ListRowLink } from '@/shared/ui/list-row-link';

/** One line under a refund request: what happened, or the reason it was rejected. */
function refundDetail(refund: CustomerRefund): string {
  switch (refund.status) {
    case 'requested':
      return `Requested ${formatDateTime(refund.requestedAt)}. We are reviewing it.`;
    case 'approved':
      return `Requested ${formatDateTime(refund.requestedAt)}. Approved, the refund is being prepared.`;
    case 'processing':
      return `Requested ${formatDateTime(refund.requestedAt)}. The money is on its way back.`;
    case 'refunded':
      return `Requested ${formatDateTime(refund.requestedAt)}. Refunded ${formatDateTime(refund.updatedAt)}.`;
    case 'rejected':
      return `Requested ${formatDateTime(refund.requestedAt)}. Rejected${
        refund.rejectionReason ? `: ${refund.rejectionReason}` : '.'
      }`;
  }
}

/**
 * `/account/refunds`: every refund request of the logged in customer, newest first, with its
 * order, amount and status. A rejected request shows the reason. A failed attempt is internal, so
 * the customer sees such a refund as still processing.
 */
export function MyRefundsPage() {
  const [page, setPage] = useState(1);
  const refunds = useQuery(refundQueries.list(page));

  return (
    <CustomerListPage
      documentTitle="My refunds"
      heading="My refund requests"
      description="Every refund you asked for, newest first. A refund is always the full amount of the order. Open an order to request one."
      query={refunds}
      page={page}
      onPage={setPage}
      noun="requests"
      loadingLabel="Loading your refunds"
      skeletonCount={2}
      skeletonClassName="h-24 rounded-xl"
      errorText="We could not load your refund requests."
      isEmpty={(data) => data.refunds.length === 0}
      empty={{
        icon: Undo2Icon,
        title: 'No refund requests yet',
        hint: 'If you need to send an order back, open it from My orders and request a refund there.',
        action: (
          <Button asChild>
            <NavLink to={routePaths.accountOrders}>See my orders</NavLink>
          </Button>
        ),
      }}
      listLabel="Refund requests"
    >
      {(data) =>
        data.refunds.map((refund) => (
          <li key={refund.id}>
            <ListRowLink
              to={orderPath(refund.orderId)}
              trailing={formatMoney(refund.amountMinor, refund.currency)}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Order {orderReference(refund.orderId)}</span>
                <RefundStatusBadge status={refund.status} />
              </div>
              <span className="text-sm text-muted-foreground">{refundDetail(refund)}</span>
            </ListRowLink>
          </li>
        ))
      }
    </CustomerListPage>
  );
}
