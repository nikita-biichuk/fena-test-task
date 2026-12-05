import { DatePicker } from '@/shared/ui/date-picker';
import { FilterField } from './list-filters';

interface DateRangeFilterProps {
  fromLabel: string;
  toLabel: string;
  from: string | undefined;
  to: string | undefined;
  setFilter: (name: 'from' | 'to', value: string | undefined) => void;
}

/** Each is limited by the other, so the range cannot be backwards. */
export function DateRangeFilter({ fromLabel, toLabel, from, to, setFilter }: DateRangeFilterProps) {
  return (
    <>
      <FilterField label={fromLabel}>
        {(id) => (
          <DatePicker
            id={id}
            value={from}
            max={to}
            placeholder="Any date"
            onChange={(value) => setFilter('from', value)}
          />
        )}
      </FilterField>
      <FilterField label={toLabel}>
        {(id) => (
          <DatePicker
            id={id}
            value={to}
            min={from}
            placeholder="Any date"
            onChange={(value) => setFilter('to', value)}
          />
        )}
      </FilterField>
    </>
  );
}
