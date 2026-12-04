import { useState } from 'react';
import { ChevronRightIcon, CreditCardIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge, paymentQueries } from '@/entities/payment';
import { orderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { OlderNewer } from '@/shared/ui/older-newer';
import { Skeleton } from '@/shared/ui/skeleton';

/**
 * `/account/payments`: every payment attempt of the logged in customer, newest first, with the
 * order it was for, the amount, how it ended and when. A failed attempt says why.
 */
export function MyPaymentsPage() {
  const [page, setPage] = useState(1);
  const payments = useQuery(paymentQueries.list(page));
  const data = payments.data;

  return (
    <div className="flex flex-col gap-6">
      <title>My payments · Fena shop</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My payments</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Every payment attempt on your orders, newest first. A failed attempt leaves the order open
          until it expires, so you can try again.
        </p>
      </header>

      {payments.isPending ? (
        <div aria-busy="true" aria-label="Loading your payments" className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : null}

      {payments.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load your payments.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void payments.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {data && data.payments.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
          <CreditCardIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium">No payments yet</p>
            <p className="text-muted-foreground">
              When you pay for an order, each attempt shows up here.
            </p>
          </div>
          <Button asChild>
            <NavLink to={routePaths.accountOrders}>See my orders</NavLink>
          </Button>
        </div>
      ) : null}

      {data && data.payments.length > 0 ? (
        <>
          <ul aria-label="Payment attempts" className="flex flex-col gap-3">
            {data.payments.map((attempt) => (
              <li key={attempt.id}>
                <NavLink
                  to={orderPath(attempt.orderId)}
                  className="flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">Order {orderReference(attempt.orderId)}</span>
                      <PaymentOutcomeBadge outcome={attempt.outcome} />
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {formatDateTime(attempt.createdAt)}
                      {attempt.reason ? ` · ${PAYMENT_FAILURE_LABELS[attempt.reason]}` : ''}
                    </span>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(attempt.amountMinor, attempt.currency)}
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </NavLink>
              </li>
            ))}
          </ul>
          <OlderNewer page={page} hasMore={data.hasMore} onPage={setPage} noun="attempts" />
        </>
      ) : null}
    </div>
  );
}
