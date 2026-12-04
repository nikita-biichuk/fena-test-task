import { ActivityIcon, MailWarningIcon, TriangleAlertIcon, UndoIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  DASHBOARD_RANGES,
  formatMoney,
  type DashboardRange,
  type DashboardResponse,
} from '@fena-test-task/shared';
import { ORDER_STATUS_LABELS } from '@/entities/order';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { queuesBoardUrl, routePaths } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { dashboardQueries } from '../api/dashboard-queries';
import { formatRate } from '../lib/format-rate';

const RANGE_LABELS: Record<DashboardRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  all: 'All time',
};

const RANGE_PHRASES: Record<DashboardRange, string> = {
  '7d': 'in the last 7 days',
  '30d': 'in the last 30 days',
  all: 'since the shop opened',
};

const isRange = (value: string | null): value is DashboardRange =>
  (DASHBOARD_RANGES as readonly string[]).includes(value ?? '');

const STATUS_ORDER = ['pending', 'paid', 'expired', 'refunded'] as const;

/**
 * `/admin`: how the shop is doing. Orders by status, conversion, refund rate, failed emails, and
 * revenue per currency, for the last 7 days, the last 30 days or all time (kept in the URL). Every
 * number is worked out by the server over the window.
 */
export function AdminPage() {
  const [params, setParams] = useSearchParams();
  const rawRange = params.get('range');
  const range: DashboardRange = isRange(rawRange) ? rawRange : '7d';
  const dashboard = useQuery(dashboardQueries.get(range));
  const data = dashboard.data;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Dashboard"
        description="How the shop is doing. Pick a window; every figure below follows it."
        actions={
          <div role="group" aria-label="Time window" className="flex gap-1.5">
            {DASHBOARD_RANGES.map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={value === range ? 'default' : 'outline'}
                aria-pressed={value === range}
                onClick={() => setParams(value === '7d' ? {} : { range: value })}
              >
                {RANGE_LABELS[value]}
              </Button>
            ))}
          </div>
        }
      />

      {dashboard.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading the dashboard"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : null}

      {dashboard.isError && !data ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load the dashboard.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void dashboard.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {data ? (
        <div className="flex flex-col gap-6" aria-busy={dashboard.isPlaceholderData}>
          <section
            aria-label="Orders and rates"
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
          >
            <OrdersByStatus data={data} />
            <RateCard
              title="Conversion"
              rate={data.conversion.rate}
              detail={`${data.conversion.paid} paid of ${data.conversion.paid + data.conversion.expired} paid or expired`}
              help="Orders paid divided by orders paid plus expired, among orders created in this window."
            />
            <RateCard
              title="Refund rate"
              rate={data.refundRate.rate}
              detail={`${data.refundRate.refunded} refunded of ${data.refundRate.paid} paid`}
              help="Orders refunded divided by orders paid, among orders paid in this window."
            />
            <AttentionCard
              icon={MailWarningIcon}
              title="Failed emails"
              value={String(data.failedEmails)}
              hint={
                data.failedEmails === 0
                  ? 'Every email went out. Nothing to retry.'
                  : 'These could not be sent. Retry them once email works again.'
              }
              action={
                <Button asChild variant={data.failedEmails > 0 ? 'default' : 'outline'} size="sm">
                  <Link to={routePaths.adminEmails}>Review failed emails</Link>
                </Button>
              }
              note="Counted now, not by window."
            />
          </section>

          <section aria-labelledby="revenue-heading" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="revenue-heading" className="text-lg font-semibold tracking-tight">
                Revenue by currency
              </h2>
              <p className="max-w-prose text-sm text-muted-foreground">
                Paid {RANGE_PHRASES[range]}, minus refunded {RANGE_PHRASES[range]}, VAT included.
                Currencies are never added together.
              </p>
            </div>
            {data.revenue.length === 0 ? (
              <p className="rounded-xl bg-muted p-6 text-muted-foreground">
                No paid orders or refunds {RANGE_PHRASES[range]}.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {data.revenue.map((row) => (
                  <Card key={row.currency}>
                    <CardHeader>
                      <CardDescription>{row.currency} net revenue</CardDescription>
                      <CardTitle className="text-3xl tabular-nums">
                        {formatMoney(row.netMinor, row.currency)}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="text-sm text-muted-foreground">
                      <dl className="flex flex-col gap-1">
                        <div className="flex justify-between gap-3">
                          <dt>Paid</dt>
                          <dd className="tabular-nums">
                            {formatMoney(row.paidMinor, row.currency)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt>Refunded</dt>
                          <dd className="tabular-nums">
                            −{formatMoney(row.refundedMinor, row.currency)}
                          </dd>
                        </div>
                      </dl>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section aria-label="Shortcuts" className="grid gap-4 md:grid-cols-2">
            <AttentionCard
              icon={UndoIcon}
              title="Refund requests"
              value="Queue"
              hint="Approve or reject requests, then simulate the provider's answer."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link to={routePaths.adminRefunds}>Open the refunds queue</Link>
                </Button>
              }
            />
            <AttentionCard
              icon={ActivityIcon}
              title="Queues"
              value="Bull Board"
              hint="See the email, expiry and refund queues, and their failed jobs."
              action={
                <Button asChild variant="outline" size="sm">
                  <a href={queuesBoardUrl} target="_blank" rel="noopener noreferrer">
                    Open Bull Board
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </Button>
              }
            />
          </section>
        </div>
      ) : null}
    </div>
  );
}

function OrdersByStatus({ data }: { data: DashboardResponse }) {
  return (
    <Card className="md:col-span-2 xl:col-span-1">
      <CardHeader>
        <CardDescription>Orders by status</CardDescription>
        <CardTitle className="text-sm font-normal text-muted-foreground">
          Orders created in this window
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {STATUS_ORDER.map((status) => (
            <div key={status} className="flex flex-col">
              <dt className="text-sm text-muted-foreground">{ORDER_STATUS_LABELS[status]}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{data.ordersByStatus[status]}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function RateCard({
  title,
  rate,
  detail,
  help,
}: {
  title: string;
  rate: number | null;
  detail: string;
  help: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{formatRate(rate)}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm">
        <p>{rate === null ? 'Nothing to compare yet.' : detail}</p>
        <p className="text-muted-foreground">{help}</p>
      </CardContent>
    </Card>
  );
}

function AttentionCard({
  icon: Icon,
  title,
  value,
  hint,
  action,
  note,
}: {
  icon: typeof MailWarningIcon;
  title: string;
  value: string;
  hint: string;
  action: React.ReactNode;
  note?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription className="flex items-center gap-1.5">
          <Icon className="size-4" aria-hidden="true" />
          {title}
        </CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3 text-sm">
        <p className="text-muted-foreground">{hint}</p>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
        {action}
      </CardContent>
    </Card>
  );
}
