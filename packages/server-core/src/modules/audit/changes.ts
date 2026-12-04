import type { AuditMetadata } from '@fena-test-task/shared';

type Changes = NonNullable<AuditMetadata['changes']>;

/** One side (before or after) of a change, as the audit metadata stores it. */
type ChangeValue = Changes[string]['from'];

/**
 * The before and after values of the named fields that differ (`!==`), in the shape of the audit
 * metadata's `changes`. Empty when nothing changed.
 */
export function changesBetween<Field extends string>(
  before: Readonly<Record<Field, ChangeValue>>,
  after: Readonly<Record<Field, ChangeValue>>,
  fields: readonly Field[],
): Changes {
  const changes: Changes = {};
  for (const field of fields) {
    if (before[field] !== after[field]) changes[field] = { from: before[field], to: after[field] };
  }
  return changes;
}
