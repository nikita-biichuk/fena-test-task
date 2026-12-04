import { formatMoney, type Currency, type PricedLine } from '@fena-test-task/shared';

interface PriceLinesProps {
  lines: readonly PricedLine[];
  currency: Currency;
}

/**
 * The lines of a quote or an order: for each the product, quantity times unit price (excluding
 * VAT), any discount, its net and VAT, and its total. The line total is the authoritative amount.
 */
export function PriceLines({ lines, currency }: PriceLinesProps) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {lines.map((line) => (
        <li key={line.productId} className="flex items-start justify-between gap-4 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium">{line.name}</span>
            <span className="text-sm text-muted-foreground">
              {line.quantity} × {formatMoney(line.unitPriceMinor, currency)} excl. VAT
            </span>
            <span className="text-sm text-muted-foreground">
              {line.discountMinor > 0
                ? `Discount −${formatMoney(line.discountMinor, currency)} · `
                : ''}
              Net {formatMoney(line.netMinor, currency)} · VAT{' '}
              {formatMoney(line.vatMinor, currency)}
            </span>
          </div>
          <span className="shrink-0 font-medium tabular-nums">
            {formatMoney(line.totalMinor, currency)}
          </span>
        </li>
      ))}
    </ul>
  );
}
