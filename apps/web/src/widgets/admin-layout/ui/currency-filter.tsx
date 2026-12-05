import { CURRENCIES } from '@fena-test-task/shared';
import { SelectFilter } from './select-filter';

interface CurrencyFilterProps {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

const CURRENCY_OPTIONS = CURRENCIES.map((currency) => ({ value: currency, label: currency }));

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
