import { CURRENCIES } from '@fena-test-task/shared';
import { SelectFilter } from './select-filter';

interface CurrencyFilterProps {
  /** The currency now in the URL. */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

const CURRENCY_OPTIONS = CURRENCIES.map((currency) => ({ value: currency, label: currency }));

/** The filter every money list has: one of the order currencies, or any. */
export function CurrencyFilter({ value, onChange }: CurrencyFilterProps) {
  return (
    <SelectFilter
      label="Currency"
      anyLabel="Any currency"
      value={value}
      onChange={onChange}
      options={CURRENCY_OPTIONS}
    />
  );
}
