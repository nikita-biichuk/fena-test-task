import { Input } from '@/shared/ui/input';
import { FilterField } from './list-filters';

interface DateRangeFilterProps {
  fromLabel: string;
  toLabel: string;
  /** The `from` and `to` days now in the URL, such as `2026-12-04`. */
  from: string | undefined;
  to: string | undefined;
  /** Sets one end of the range; `undefined` clears it. */
  setFilter: (name: 'from' | 'to', value: string | undefined) => void;
}

/** Two date filters, "from" and "to", each limited by the other so the range cannot be backwards. */
export function DateRangeFilter({ fromLabel, toLabel, from, to, setFilter }: DateRangeFilterProps) {
  return (
    <>
      <FilterField label={fromLabel}>
        {(id) => (
          <Input
            id={id}
            type="date"
            value={from ?? ''}
            max={to}
            onChange={(event) => setFilter('from', event.target.value || undefined)}
          />
        )}
      </FilterField>
      <FilterField label={toLabel}>
        {(id) => (
          <Input
            id={id}
            type="date"
            value={to ?? ''}
            min={from}
            onChange={(event) => setFilter('to', event.target.value || undefined)}
          />
        )}
      </FilterField>
    </>
  );
}
