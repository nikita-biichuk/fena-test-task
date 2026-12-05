import { Link } from 'react-router';
import { MailWarningIcon } from 'lucide-react';
import type { DashboardResponse } from '@fena-test-task/shared';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { AttentionCard, OrdersByStatus, RateCard } from './stat-cards';

/** The row of order counts, rates and failed emails. */
export function DashboardFigures({ data }: { data: DashboardResponse }) {
  const { conversion, refundRate, failedEmails } = data;
  return (
    <section aria-label="Orders and rates" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <OrdersByStatus data={data} />
      <RateCard
        title="Conversion"
        rate={conversion.rate}
        detail={`${conversion.paid} paid of ${conversion.paid + conversion.expired} paid or expired`}
        help="Orders paid divided by orders paid plus expired, among orders created in this window."
      />
      <RateCard
        title="Refund rate"
        rate={refundRate.rate}
        detail={`${refundRate.refunded} refunded of ${refundRate.paid} paid`}
        help="Orders refunded divided by orders paid, among orders paid in this window."
      />
      <AttentionCard
        icon={MailWarningIcon}
        title="Failed emails"
        value={String(failedEmails)}
        hint={
          failedEmails === 0
            ? 'Every email went out. Nothing to retry.'
            : 'These could not be sent. Retry them once email works again.'
        }
        action={
          <Button asChild variant={failedEmails > 0 ? 'default' : 'outline'} size="sm">
            <Link to={routePaths.adminEmails}>Review failed emails</Link>
          </Button>
        }
        note="Counted now, not by window."
      />
    </section>
  );
}
