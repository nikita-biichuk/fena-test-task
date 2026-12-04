import {
  formatMoney,
  type AppliedCoupon,
  type Currency,
  type OrderTotals,
} from '@fena-test-task/shared';

interface PriceBreakdownProps {
  totals: OrderTotals;
  currency: Currency;
  vatRatePercent: number;
  coupon: AppliedCoupon | null;
}

/** The order totals: subtotal, discount, net, VAT and the total to pay. */
export function PriceBreakdown({ totals, currency, vatRatePercent, coupon }: PriceBreakdownProps) {
  const money = (minor: number) => formatMoney(minor, currency);
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <Row label="Subtotal" value={money(totals.subtotalMinor)} />
      {coupon ? (
        <Row
          label={`Discount (${coupon.code}, ${coupon.discountPercentage}%)`}
          value={`−${money(totals.discountMinor)}`}
        />
      ) : null}
      <Row label="Net" value={money(totals.netMinor)} />
      <Row label={`VAT (${vatRatePercent}%)`} value={money(totals.vatMinor)} />
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t pt-3 text-base">
        <dt className="font-semibold">Total</dt>
        <dd className="text-lg font-semibold tabular-nums">{money(totals.totalMinor)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
