import { Injectable } from '@nestjs/common';
import {
  AUDIT_ACTION_CATEGORY,
  auditMetadataSchema,
  type AdminAuditListQuery,
  type AuditAction,
  type AuditActorType,
  type AuditCategory,
  type AuditMetadata,
  type AuditOutcome,
  type AuditTargetType,
  type ListPage,
} from '@fena-test-task/shared';
import { RequestContext } from '../../infrastructure/logging';
import { AuditRepository } from './audit.repository';
import { redactPersonalChanges } from './redaction';
import type { AuditLogRow } from './audit.schema';

export interface AuditActor {
  type: AuditActorType;
  id?: string;
}

/** If the event relates to an order, the target is the order. */
interface AuditTarget {
  type: AuditTargetType;
  id: string;
}

interface AuditEntry {
  action: AuditAction;
  outcome?: AuditOutcome;
  actor: AuditActor;
  target?: AuditTarget;
  metadata?: AuditMetadata;
}

export interface AuditRecord {
  id: number;
  occurredAt: Date;
  category: AuditCategory;
  action: string;
  outcome: AuditOutcome;
  actor: AuditActor;
  target: AuditTarget | null;
  requestId: string | null;
  metadata: AuditMetadata;
}

// Audit rows outlive everything and admins read them, so secrets and message bodies stay out.
const FORBIDDEN_KEY = /token|secret|password|cookie|authorization|^body(html|text)?$|html|^link$/i;

/** Audit rows join the open transaction, so a row commits or rolls back with its change. */
@Injectable()
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  async record(entry: AuditEntry): Promise<AuditRecord> {
    const metadata = auditMetadataSchema.parse(entry.metadata ?? {});
    assertNoSecrets(metadata);
    const row = await this.repository.insert({
      category: AUDIT_ACTION_CATEGORY[entry.action],
      action: entry.action,
      outcome: entry.outcome ?? 'success',
      actorType: entry.actor.type,
      actorId: entry.actor.id ?? null,
      targetType: entry.target?.type ?? null,
      targetId: entry.target?.id ?? null,
      requestId: RequestContext.requestId() ?? null,
      metadata,
    });
    return toRecord(row);
  }

  async list(query: AdminAuditListQuery): Promise<ListPage<AuditRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.list(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  /**
   * For an account deletion, inside its transaction: blanks the name, email and suspension reason
   * that earlier audit rows about the customer still hold. Nothing else in the log can change (a
   * trigger allows only this).
   */
  async redactPersonalData(customerId: string): Promise<number> {
    await this.repository.allowRedaction();
    let redacted = 0;
    for (const row of await this.repository.findPersonalRowsOf(customerId)) {
      const metadata = redactPersonalChanges(row.metadata);
      if (!metadata) continue;
      await this.repository.redact(row.id, metadata);
      redacted += 1;
    }
    return redacted;
  }

  /** Oldest first, so the newest comes last. */
  async listForTarget(target: AuditTarget): Promise<AuditRecord[]> {
    const rows = await this.repository.listForTarget(target.type, target.id);
    return rows.map(toRecord);
  }
}

function assertNoSecrets(value: unknown, path = 'metadata'): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoSecrets(item, `${path}[${index}]`));
  } else if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      if (FORBIDDEN_KEY.test(key)) {
        throw new Error(`Audit metadata must not contain secrets or bodies: ${path}.${key}`);
      }
      assertNoSecrets(nested, `${path}.${key}`);
    }
  }
}

function toRecord(row: AuditLogRow): AuditRecord {
  return {
    id: row.id,
    occurredAt: row.occurredAt,
    category: row.category as AuditCategory,
    action: row.action,
    outcome: row.outcome as AuditOutcome,
    actor: { type: row.actorType as AuditActorType, ...(row.actorId ? { id: row.actorId } : {}) },
    target:
      row.targetType && row.targetId
        ? { type: row.targetType as AuditTargetType, id: row.targetId }
        : null,
    requestId: row.requestId,
    metadata: row.metadata,
  };
}
