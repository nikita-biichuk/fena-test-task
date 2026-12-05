import { NativeSelect } from '@/shared/ui/native-select';
import { FilterField } from './list-filters';

/** One choice of a `SelectFilter`. */
export interface FilterOption {
  value: string;
  label: string;
}

interface SelectFilterProps {
  label: string;
  /** The text of the empty choice, which clears the filter, such as "Any status". */
  anyLabel: string;
  /** The value now in the URL. */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  options: readonly FilterOption[];
}

/** A labelled filter that picks one of a fixed set of values, or none. */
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
