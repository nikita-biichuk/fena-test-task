import { GlobeIcon } from 'lucide-react';
import { COUNTRIES, CURRENCY_BY_COUNTRY, type Country } from '@fena-test-task/shared';
import { useShopper } from '@/entities/session';
import { COUNTRY_LABELS, CURRENCY_SYMBOLS } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

/**
 * Lets a guest choose where they shop: the United Kingdom in pounds or Ireland in euros. The
 * choice is remembered. A logged in customer always sees their own region, so nothing is offered.
 */
export function RegionPicker() {
  const shopper = useShopper();
  if (!shopper.canChooseRegion) return null;
  const symbol = CURRENCY_SYMBOLS[shopper.currency];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="lg"
          className="h-9 min-w-11 gap-1.5 px-2.5"
          aria-label={`Region: ${COUNTRY_LABELS[shopper.country]}, ${shopper.currency}. Change region`}
        >
          <GlobeIcon aria-hidden="true" />
          <span aria-hidden="true">
            {shopper.country} {symbol}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>Shop in</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={shopper.country}
          onValueChange={(value) => shopper.chooseRegion(value as Country)}
        >
          {COUNTRIES.map((country) => (
            <DropdownMenuRadioItem key={country} value={country}>
              {COUNTRY_LABELS[country]} ({CURRENCY_SYMBOLS[CURRENCY_BY_COUNTRY[country]]}{' '}
              {CURRENCY_BY_COUNTRY[country]})
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
