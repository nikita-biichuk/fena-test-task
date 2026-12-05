import type { AuditTargetType } from '@fena-test-task/shared';
import type { OutboxRow } from '../notifications.schema';

/** The record an outbox row is about, or `null` when the row has none. */
export function outboxTargetOf(row: OutboxRow): { type: AuditTargetType; id: string } | null {
  return row.targetType && row.targetId
    ? { type: row.targetType as AuditTargetType, id: row.targetId }
    : null;
}
