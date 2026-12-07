import { BanknoteIcon } from 'lucide-react';
import { formatMoney, type DashboardRange, type DashboardResponse } from '@fena-test-task/shared';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { IconTile } from '@/shared/ui/status-tone';
import { RANGE_PHRASES } from '../model/ranges';

interface RevenueSectionProps {
  revenue: DashboardResponse['revenue'];
  range: DashboardRange;
}

export function RevenueSection({ revenue, range }: RevenueSectionProps) {
  const phrase = RANGE_PHRASES[range];
  return (
    <section aria-labelledby="revenue-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="revenue-heading" className="text-lg font-semibold tracking-tight">
          Revenue by currency
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Paid {phrase}, minus refunded {phrase}, VAT included. Currencies are never added together.
        </p>
      </div>
      {revenue.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-muted-foreground">
          No paid orders or refunds {phrase}.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {revenue.map((row) => (
            <Card key={row.currency}>
              <CardHeader className="flex items-start gap-3">
                <IconTile icon={BanknoteIcon} tone="info" />
                <div className="flex flex-col gap-1">
                  <CardDescription>{row.currency} net revenue</CardDescription>
                  <CardTitle className="text-3xl tabular-nums">
                    {formatMoney(row.netMinor, row.currency)}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                <dl className="flex flex-col gap-1">
                  <div className="flex justify-between gap-3">
                    <dt>Paid</dt>
                    <dd className="font-medium text-success tabular-nums">
                      {formatMoney(row.paidMinor, row.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Refunded</dt>
                    <dd className="font-medium text-destructive tabular-nums">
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
  );
}
