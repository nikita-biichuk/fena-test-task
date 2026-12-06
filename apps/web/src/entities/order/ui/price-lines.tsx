import { formatMoney, type Currency, type PricedLine } from '@fena-test-task/shared';
import { ProductIcon, ProductLink } from '@/entities/product/@x/order';

interface PriceLinesProps {
  lines: readonly PricedLine[];
  currency: Currency;
  /** The admin order page links each name to the products list on that product. */
  linkProducts?: boolean;
}

/** The line total is the authoritative amount. */
export function PriceLines({ lines, currency, linkProducts = false }: PriceLinesProps) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {lines.map((line) => (
        <li key={line.productId} className="flex items-start justify-between gap-4 py-3">
          <div className="flex min-w-0 items-start gap-3">
            <ProductIcon icon={line.icon} category={line.category} className="size-10" />
            <div className="flex min-w-0 flex-col gap-0.5">
              {linkProducts ? (
                <ProductLink productId={line.productId} name={line.name} className="w-fit" />
              ) : (
                <span className="font-medium">{line.name}</span>
              )}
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
          </div>
          <span className="shrink-0 font-medium tabular-nums">
            {formatMoney(line.totalMinor, currency)}
          </span>
        </li>
      ))}
    </ul>
  );
}
