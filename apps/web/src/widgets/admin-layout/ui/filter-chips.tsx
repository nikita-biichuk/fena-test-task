import { XIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { isApiError } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { filterNameQueries, type FilterKind } from '../api/filter-name-queries';

const KINDS: Record<FilterKind, { title: string; removeLabel: string }> = {
  customer: { title: 'Customer', removeLabel: 'Remove customer filter' },
  order: { title: 'Order', removeLabel: 'Remove order filter' },
  coupon: { title: 'Coupon', removeLabel: 'Remove coupon filter' },
  product: { title: 'Product', removeLabel: 'Remove product filter' },
};

export interface FilterChipSpec {
  kind: FilterKind;
  /** The ID in the URL; no ID, no chip. */
  id: string | undefined;
  onRemove: () => void;
}

function useChipText(kind: FilterKind, id: string): string {
  const name = useQuery(filterNameQueries[kind](id));
  if (name.isPending) return 'loading…';
  if (name.isError) {
    const status = isApiError(name.error) ? name.error.status : undefined;
    return status === 404 || status === 400 ? 'not found' : 'could not be loaded';
  }
  return name.data ?? 'not found';
}

function FilterChip({ kind, id, onRemove }: FilterChipSpec & { id: string }) {
  const { title, removeLabel } = KINDS[kind];
  const text = `${title}: ${useChipText(kind, id)}`;
  return (
    <li className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-0.5 pl-3 text-sm">
      <span className="truncate" title={text}>
        {text}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="rounded-full"
        aria-label={removeLabel}
        onClick={onRemove}
      >
        <XIcon aria-hidden="true" />
      </Button>
    </li>
  );
}

/** The ID filters of a list as removable chips that name the record, never only a raw ID. */
export function FilterChips({ chips }: { chips: readonly FilterChipSpec[] }) {
  const active = chips.filter((chip): chip is FilterChipSpec & { id: string } => Boolean(chip.id));
  if (active.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      {active.map((chip) => (
        <FilterChip key={chip.kind} {...chip} />
      ))}
    </ul>
  );
}
