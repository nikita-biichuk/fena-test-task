import { XIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { isApiError, isRateLimited, rateLimitedMessage } from '@/shared/api';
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
  /** Says what role the record plays when that is not its kind (an audit log actor or target). */
  title?: string;
  removeLabel?: string;
}

/** The chip of one ID filter field of a list, removed by clearing that field. */
export function idChip<Field extends string>(
  kind: FilterKind,
  field: Field,
  list: {
    values: Partial<Record<Field, string>>;
    setFilter: (name: Field, value: undefined) => void;
  },
): FilterChipSpec {
  return { kind, id: list.values[field], onRemove: () => list.setFilter(field, undefined) };
}

function useChipText(kind: FilterKind, id: string): { text: string; title?: string } {
  const name = useQuery(filterNameQueries[kind](id));
  if (name.isPending) return { text: 'loading…' };
  if (name.isError) {
    if (isRateLimited(name.error)) {
      return { text: 'could not be loaded', title: rateLimitedMessage(name.error) };
    }
    const status = isApiError(name.error) ? name.error.status : undefined;
    return { text: status === 404 || status === 400 ? 'not found' : 'could not be loaded' };
  }
  return { text: name.data ?? 'not found' };
}

function FilterChip({ kind, id, onRemove, ...roles }: FilterChipSpec & { id: string }) {
  const { title, removeLabel } = { ...KINDS[kind], ...roles };
  const chip = useChipText(kind, id);
  const text = `${title}: ${chip.text}`;
  return (
    <li className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-0.5 pl-3 text-sm">
      <span className="truncate" title={chip.title ?? text}>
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
        <FilterChip key={chip.removeLabel ?? chip.kind} {...chip} />
      ))}
    </ul>
  );
}
