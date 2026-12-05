import { useState } from 'react';
import { CreditCardIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge, paymentQueries } from '@/entities/payment';
import { orderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import { CustomerListPage } from '@/shared/ui/customer-list-page';
import { ListRowLink } from '@/shared/ui/list-row-link';

/**
 * `/account/payments`: every payment attempt of the logged in customer, newest first, with the
 * order it was for, the amount, how it ended and when. A failed attempt says why.
 */
export function MyPaymentsPage() {
  const [page, setPage] = useState(1);
  const payments = useQuery(paymentQueries.list(page));

  return (
    <CustomerListPage
      documentTitle="My payments"
      heading="My payments"
      description="Every payment attempt on your orders, newest first. A failed attempt leaves the order open until it expires, so you can try again."
      query={payments}
      page={page}
      onPage={setPage}
      noun="attempts"
      loadingLabel="Loading your payments"
      skeletonCount={3}
      skeletonClassName="h-20 rounded-xl"
      errorText="We could not load your payments."
      isEmpty={(data) => data.payments.length === 0}
      empty={{
        icon: CreditCardIcon,
        title: 'No payments yet',
        hint: 'When you pay for an order, each attempt shows up here.',
        action: (
          <Button asChild>
            <NavLink to={routePaths.accountOrders}>See my orders</NavLink>
          </Button>
        ),
      }}
      listLabel="Payment attempts"
    >
      {(data) =>
        data.payments.map((attempt) => (
          <li key={attempt.id}>
            <ListRowLink
              to={orderPath(attempt.orderId)}
              trailing={formatMoney(attempt.amountMinor, attempt.currency)}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Order {orderReference(attempt.orderId)}</span>
                <PaymentOutcomeBadge outcome={attempt.outcome} />
              </div>
              <span className="text-sm text-muted-foreground">
                {formatDateTime(attempt.createdAt)}
                {attempt.reason ? ` · ${PAYMENT_FAILURE_LABELS[attempt.reason]}` : ''}
              </span>
            </ListRowLink>
          </li>
        ))
      }
    </CustomerListPage>
  );
}
