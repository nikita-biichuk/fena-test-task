import { Link } from 'react-router';
import { MailCheckIcon, MailWarningIcon, TrendingUpIcon, Undo2Icon } from 'lucide-react';
import type { DashboardRange, DashboardResponse } from '@fena-test-task/shared';
import { adminLinks, routePaths } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { CountLink } from '@/shared/ui/text-link';
import { RANGE_PHRASES, windowStartDay } from '../model/ranges';
import { AttentionCard, OrdersByStatus, RateCard } from './stat-cards';

export function DashboardFigures({
  data,
  range,
}: {
  data: DashboardResponse;
  range: DashboardRange;
}) {
  const { conversion, refundRate, failedEmails } = data;
  return (
    <section aria-label="Orders and rates" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <OrdersByStatus data={data} range={range} />
      <RateCard
        icon={TrendingUpIcon}
        tone="success"
        title="Conversion"
        rate={conversion.rate}
        detail={
          <>
            <CountLink
              count={conversion.paid}
              to={adminLinks.orders({ status: 'completed', from: windowStartDay(range) })}
              label={`${pluralize(conversion.paid, 'completed order')} ${RANGE_PHRASES[range]}`}
            />{' '}
            paid of {conversion.paid + conversion.expired} paid or expired
          </>
        }
        help="Orders paid divided by orders paid plus expired, among orders created in this window."
      />
      <RateCard
        icon={Undo2Icon}
        tone="warning"
        title="Refund rate"
        rate={refundRate.rate}
        detail={
          <>
            <CountLink
              count={refundRate.refunded}
              to={adminLinks.refunds({ status: 'refunded' })}
              label={`${pluralize(refundRate.refunded, 'completed refund')}, list them in the refunds queue`}
            />{' '}
            refunded of {refundRate.paid} paid
          </>
        }
        help="Orders refunded divided by orders paid, among orders paid in this window."
      />
      <AttentionCard
        icon={failedEmails === 0 ? MailCheckIcon : MailWarningIcon}
        tone={failedEmails === 0 ? 'success' : 'destructive'}
        title="Failed emails"
        value={
          <CountLink
            count={failedEmails}
            to={routePaths.adminEmails}
            label={`${pluralize(failedEmails, 'failed email')}, open the list`}
          />
        }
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
