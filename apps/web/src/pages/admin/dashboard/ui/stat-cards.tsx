import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { DashboardResponse } from '@fena-test-task/shared';
import { ORDER_STATUS_LABELS } from '@/entities/order';
import { formatRate } from '@/shared/lib/format';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

const STATUS_ORDER = ['pending', 'paid', 'expired', 'refunded'] as const;

/** How many orders created in the window sit in each status. */
export function OrdersByStatus({ data }: { data: DashboardResponse }) {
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

interface RateCardProps {
  title: string;
  rate: number | null;
  detail: string;
  help: string;
}

/** A ratio as a percentage, with the counts behind it and how it is worked out. */
export function RateCard({ title, rate, detail, help }: RateCardProps) {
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

interface AttentionCardProps {
  icon: LucideIcon;
  title: string;
  value: string;
  hint: string;
  action: ReactNode;
  note?: string;
}

/** A figure or a shortcut that asks for the admin's attention, with the button that deals with it. */
export function AttentionCard({
  icon: Icon,
  title,
  value,
  hint,
  action,
  note,
}: AttentionCardProps) {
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
