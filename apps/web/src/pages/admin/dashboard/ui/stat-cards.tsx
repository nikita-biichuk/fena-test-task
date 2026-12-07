import type { ReactNode } from 'react';
import { ShoppingBagIcon, type LucideIcon } from 'lucide-react';
import {
  ORDER_PAYMENT_STATUSES,
  type DashboardRange,
  type DashboardResponse,
} from '@fena-test-task/shared';
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from '@/entities/order';
import { adminLinks } from '@/shared/config';
import { formatRate, pluralize } from '@/shared/lib/format';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { IconTile, StatusDot, type StatusTone } from '@/shared/ui/status-tone';
import { CountLink } from '@/shared/ui/text-link';
import { RANGE_PHRASES, windowStartDay } from '../model/ranges';

export function OrdersByStatus({
  data,
  range,
}: {
  data: DashboardResponse;
  range: DashboardRange;
}) {
  const from = windowStartDay(range);
  return (
    <Card className="md:col-span-2 xl:col-span-1">
      <CardHeader className="flex items-start gap-3">
        <IconTile icon={ShoppingBagIcon} tone="info" />
        <div className="flex flex-col gap-1">
          <CardDescription>Orders by status</CardDescription>
          <CardTitle className="text-sm font-normal text-muted-foreground">
            Orders created in this window
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {ORDER_PAYMENT_STATUSES.map((status) => (
            <div key={status} className="flex flex-col">
              <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <StatusDot tone={ORDER_STATUS_TONES[status]} />
                {ORDER_STATUS_LABELS[status]}
              </dt>
              <dd className="text-2xl font-semibold tabular-nums">
                <CountLink
                  count={data.ordersByStatus[status]}
                  to={adminLinks.orders({ status, from })}
                  label={`${pluralize(data.ordersByStatus[status], 'order')} with status ${ORDER_STATUS_LABELS[status]} ${RANGE_PHRASES[range]}`}
                />
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

interface RateCardProps {
  icon: LucideIcon;
  tone: StatusTone;
  title: string;
  rate: number | null;
  detail: ReactNode;
  help: string;
}

export function RateCard({ icon, tone, title, rate, detail, help }: RateCardProps) {
  return (
    <Card>
      <CardHeader className="flex items-start gap-3">
        <IconTile icon={icon} tone={tone} />
        <div className="flex flex-col gap-1">
          <CardDescription>{title}</CardDescription>
          <CardTitle className="text-3xl tabular-nums">{formatRate(rate)}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm">
        <p>{rate === null ? 'Nothing to compare yet.' : detail}</p>
        <p className="text-muted-foreground">{help}</p>
      </CardContent>
    </Card>
  );
}

interface AttentionCardProps {
  icon: LucideIcon;
  tone: StatusTone;
  title: string;
  value: ReactNode;
  hint: string;
  action: ReactNode;
  note?: string;
}

export function AttentionCard({
  icon,
  tone,
  title,
  value,
  hint,
  action,
  note,
}: AttentionCardProps) {
  return (
    <Card>
      <CardHeader className="flex items-start gap-3">
        <IconTile icon={icon} tone={tone} />
        <div className="flex flex-col gap-1">
          <CardDescription>{title}</CardDescription>
          <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3 text-sm">
        <p className="text-muted-foreground">{hint}</p>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
        {action}
      </CardContent>
    </Card>
  );
}
