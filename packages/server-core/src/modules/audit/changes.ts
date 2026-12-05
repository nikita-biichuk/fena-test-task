import type { AuditMetadata } from '@fena-test-task/shared';

type Changes = NonNullable<AuditMetadata['changes']>;

type ChangeValue = Changes[string]['from'];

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
