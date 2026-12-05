import { NativeSelect } from '@/shared/ui/native-select';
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
        <NativeSelect
          id={id}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <option value="">{anyLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FilterField>
  );
}
