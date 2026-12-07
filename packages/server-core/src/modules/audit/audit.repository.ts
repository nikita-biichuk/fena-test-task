import { Injectable } from '@nestjs/common';
import { and, asc, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import type { AdminAuditListQuery, AuditMetadata, ListPage } from '@fena-test-task/shared';
import { dayRange, DatabaseService, keysetPage } from '../../infrastructure/database';
import { auditLogs, type AuditLogRow } from './audit.schema';
import { PERSONAL_CHANGE_KEYS } from './redaction';

@Injectable()
export class AuditRepository {
  constructor(private readonly database: DatabaseService) {}

  async insert(row: typeof auditLogs.$inferInsert): Promise<AuditLogRow> {
    const [inserted] = await this.database.db.insert(auditLogs).values(row).returning();
    return inserted as AuditLogRow;
  }

  /** The rows about one customer that still hold a name, an email or a suspension reason. */
  findPersonalRowsOf(customerId: string): Promise<{ id: number; metadata: AuditMetadata }[]> {
    const keys = sql.join(
      PERSONAL_CHANGE_KEYS.map((key) => sql`${key}`),
      sql`, `,
    );
    return this.database.db
      .select({ id: auditLogs.id, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.targetType, 'customer'),
          eq(auditLogs.targetId, customerId),
          isNull(auditLogs.redactedAt),
          sql`jsonb_exists_any(${auditLogs.metadata} -> 'changes', array[${keys}]::text[])`,
        ),
      );
  }

  /** Needs `allowRedaction` in the same transaction: the trigger refuses it otherwise. */
  async redact(id: number, metadata: AuditMetadata): Promise<void> {
    await this.database.db
      .update(auditLogs)
      .set({ metadata, redactedAt: sql`now()` })
      .where(eq(auditLogs.id, id));
  }

  /** Lifts the append only trigger for the rest of this transaction, and only for a redaction. */
  async allowRedaction(): Promise<void> {
    if (!this.database.inTransaction) {
      throw new Error('An audit redaction can only run inside a transaction.');
    }
    await this.database.db.execute(sql`select set_config('app.audit_redaction', 'on', true)`);
  }

  listForTarget(targetType: string, targetId: string): Promise<AuditLogRow[]> {
    return this.database.db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.targetType, targetType), eq(auditLogs.targetId, targetId)))
      .orderBy(asc(auditLogs.occurredAt), asc(auditLogs.id));
  }

  list(query: AdminAuditListQuery): Promise<ListPage<AuditLogRow>> {
    const { cursor, limit, dir, ...filters } = query;
    const where = and(
      query.category ? eq(auditLogs.category, query.category) : undefined,
      query.action ? eq(auditLogs.action, query.action) : undefined,
      query.outcome ? eq(auditLogs.outcome, query.outcome) : undefined,
      query.actorType ? eq(auditLogs.actorType, query.actorType) : undefined,
      query.actorId ? eq(auditLogs.actorId, query.actorId) : undefined,
      query.targetType ? eq(auditLogs.targetType, query.targetType) : undefined,
      query.targetId ? eq(auditLogs.targetId, query.targetId) : undefined,
      ...dayRange(auditLogs.occurredAt, query.from, query.to, query.tz),
    );
    return keysetPage({
      request: { scope: 'admin.audit', sort: 'occurredAt', dir, filters, cursor, limit },
      sort: { expression: auditLogs.occurredAt, type: 'timestamptz' },
      id: { expression: auditLogs.id, type: 'bigint' },
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(auditLogs), ...keys })
          .from(auditLogs)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }
}
