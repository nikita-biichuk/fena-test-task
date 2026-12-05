import { OptionSelect } from '@/shared/ui/option-select';
import { FilterField } from './list-filters';

interface FilterOption {
  value: string;
  label: string;
}

interface SelectFilterProps {
  label: string;
  anyLabel: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  options: readonly FilterOption[];
}

export function SelectFilter({ label, anyLabel, value, onChange, options }: SelectFilterProps) {
  return (
    <FilterField label={label}>
      {(id) => (
        <OptionSelect
          id={id}
          value={value ?? ''}
          emptyLabel={anyLabel}
          options={options}
          onChange={(next) => onChange(next || undefined)}
        />
      )}
    </FilterField>
  );
}
