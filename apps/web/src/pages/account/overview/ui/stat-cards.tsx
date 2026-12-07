import { CheckCircle2Icon, Undo2Icon, WalletIcon, type LucideIcon } from 'lucide-react';
import { formatMoney } from '@fena-test-task/shared';
import type { AccountOverview } from '@/entities/account';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { IconTile, type StatusTone } from '@/shared/ui/status-tone';

interface StatCardProps {
  icon: LucideIcon;
  tone: StatusTone;
  label: string;
  children: React.ReactNode;
  hint: string;
}

function StatCard({ icon, tone, label, children, hint }: StatCardProps) {
  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <IconTile icon={icon} tone={tone} />
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {children}
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

const FIGURE = 'font-heading text-3xl font-semibold tracking-tight tabular-nums';

/** Paid orders, the amount spent in each currency and the refunds still open. */
export function StatCards({ overview }: { overview: AccountOverview }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard
        icon={CheckCircle2Icon}
        tone="success"
        label="Paid orders"
        hint="Refunded orders included"
      >
        <p className={FIGURE}>{overview.paidOrdersCount}</p>
      </StatCard>
      <StatCard icon={WalletIcon} tone="info" label="Spent" hint="Paid, minus refunds">
        {overview.spent.length === 0 ? (
          <p className={FIGURE}>
            <span aria-hidden="true">-</span>
            <span className="sr-only">Nothing yet</span>
          </p>
        ) : (
          <ul className="flex flex-col">
            {overview.spent.map(({ currency, amountMinor }) => (
              <li key={currency} className={FIGURE}>
                {formatMoney(amountMinor, currency)}
              </li>
            ))}
          </ul>
        )}
      </StatCard>
      <StatCard
        icon={Undo2Icon}
        tone="warning"
        label="Open refunds"
        hint="Waiting for a decision or payout"
      >
        <p className={FIGURE}>{overview.openRefundsCount}</p>
      </StatCard>
    </div>
  );
}
