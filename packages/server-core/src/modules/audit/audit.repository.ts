import { Injectable } from '@nestjs/common';
import { and, asc, eq, getTableColumns } from 'drizzle-orm';
import type { AdminAuditListQuery, ListPage } from '@fena-test-task/shared';
import { dayRange, DatabaseService, keysetPage } from '../../infrastructure/database';
import { auditLogs, type AuditLogRow } from './audit.schema';

/** Inserts and reads audit rows. Uses the current transaction when there is one. */
@Injectable()
export class AuditRepository {
  constructor(private readonly database: DatabaseService) {}

  async insert(row: typeof auditLogs.$inferInsert): Promise<AuditLogRow> {
    const [inserted] = await this.database.db.insert(auditLogs).values(row).returning();
    return inserted as AuditLogRow;
  }

  listForTarget(targetType: string, targetId: string): Promise<AuditLogRow[]> {
    return this.database.db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.targetType, targetType), eq(auditLogs.targetId, targetId)))
      .orderBy(asc(auditLogs.occurredAt), asc(auditLogs.id));
  }

  /** One page of the log, filtered, newest first unless `dir` says oldest first. Keyset on (occurred_at, id): ties break on the ID so a walk never repeats or skips a row. */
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
      ...dayRange(auditLogs.occurredAt, query.from, query.to),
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
