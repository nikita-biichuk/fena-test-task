import { CheckCircle2Icon, Undo2Icon, WalletIcon, type LucideIcon } from 'lucide-react';
import { formatMoney } from '@fena-test-task/shared';
import type { AccountOverview } from '@/entities/account';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
  hint: string;
}

function StatCard({ icon: Icon, label, children, hint }: StatCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </CardTitle>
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
      <StatCard icon={CheckCircle2Icon} label="Paid orders" hint="Refunded orders included">
        <p className={FIGURE}>{overview.paidOrdersCount}</p>
      </StatCard>
      <StatCard icon={WalletIcon} label="Spent" hint="Paid, minus refunds">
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
      <StatCard icon={Undo2Icon} label="Open refunds" hint="Waiting for a decision or payout">
        <p className={FIGURE}>{overview.openRefundsCount}</p>
      </StatCard>
    </div>
  );
}
