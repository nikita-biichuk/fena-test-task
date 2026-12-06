import { COUNTRIES, CURRENCY_BY_COUNTRY, type Country } from '@fena-test-task/shared';
import { useShopper } from '@/entities/session';
import { COUNTRY_LABELS, CURRENCY_SYMBOLS } from '@/shared/config';
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from '@/shared/ui/dropdown-menu';
import { ShopInMenu } from './shop-in-menu';

/** A guest picks a region; a logged in customer gets the currency switch in the same menu instead. */
export function RegionPicker() {
  const shopper = useShopper();
  if (!shopper.canChooseRegion) return null;

  return (
    <ShopInMenu
      label={`Region: ${COUNTRY_LABELS[shopper.country]}, ${shopper.currency}. Change region`}
    >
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
    </ShopInMenu>
  );
}
