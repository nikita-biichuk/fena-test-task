import type { FilterChipSpec } from '@/widgets/admin-layout';

// The other target kinds have no record to read, and an admin actor has no read endpoint to name it.
const TARGET_KINDS = [
  'customer',
  'order',
  'coupon',
  'product',
] as const satisfies readonly FilterChipSpec['kind'][];

interface AuditIdFilters {
  actorType?: string | undefined;
  actorId?: string | undefined;
  targetType?: string | undefined;
  targetId?: string | undefined;
}

/** Chips that name the record behind a target or customer actor ID in the URL, so no ID shows bare. */
export function auditChips(
  values: AuditIdFilters,
  setFilter: (name: 'actorId' | 'targetId', value: string | undefined) => void,
): FilterChipSpec[] {
  const targetKind = TARGET_KINDS.find((kind) => kind === values.targetType);
  return [
    {
      kind: 'customer',
      id: values.actorType === 'customer' ? values.actorId : undefined,
      title: 'Actor',
      removeLabel: 'Remove actor filter',
      onRemove: () => setFilter('actorId', undefined),
    },
    {
      kind: targetKind ?? 'customer',
      id: targetKind ? values.targetId : undefined,
      title: `Target ${targetKind ?? ''}`.trim(),
      removeLabel: 'Remove target filter',
      onRemove: () => setFilter('targetId', undefined),
    },
  ];
}
