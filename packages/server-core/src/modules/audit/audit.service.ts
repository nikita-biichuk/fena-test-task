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
import type { AuditLogRow } from './audit.schema';

/** Who caused an audited step. */
export interface AuditActor {
  type: AuditActorType;
  id?: string;
}

/** What an audited step happened to. If the event relates to an order, the target is the order. */
export interface AuditTarget {
  type: AuditTargetType;
  id: string;
}

/** Input of `AuditService.record`. */
export interface AuditEntry {
  action: AuditAction;
  outcome?: AuditOutcome;
  actor: AuditActor;
  target?: AuditTarget;
  metadata?: AuditMetadata;
}

/** One audit row as services see it. */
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

// Keys that must never appear in audit metadata, at any depth. Audit rows outlive everything
// else and are shown to admins, so secrets and message bodies stay out by construction.
const FORBIDDEN_KEY = /token|secret|password|cookie|authorization|^body(html|text)?$|html|^link$/i;

/**
 * Writes and reads the audit log. `record` uses the current transaction when called inside
 * `TransactionRunner.run`, so the audit row commits or rolls back with the change it describes.
 */
@Injectable()
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  /** Appends one audit row. The category comes from the action, the request ID from the current request. */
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

  /** One page of the audit log for the admin page, filtered by category, action, outcome, actor, target and day. */
  async list(query: AdminAuditListQuery): Promise<ListPage<AuditRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.list(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  /** Every audit row about one target, oldest first, so the newest comes last. */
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
