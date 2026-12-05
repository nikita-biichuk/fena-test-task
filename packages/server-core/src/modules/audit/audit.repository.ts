import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { AdminAuditListQuery } from '@fena-test-task/shared';
import { dayRange, DatabaseService } from '../../infrastructure/database';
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

  /** One page of the log, filtered, newest first unless `dir` says oldest first. Ties break on the ID so pages never repeat a row. */
  async list(query: AdminAuditListQuery): Promise<{ rows: AuditLogRow[]; total: number }> {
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
    const direction = query.dir === 'asc' ? asc : desc;
    const rows = await this.database.db
      .select()
      .from(auditLogs)
      .where(where)
      .orderBy(direction(auditLogs.occurredAt), direction(auditLogs.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await this.database.db.select({ total: count() }).from(auditLogs).where(where);
    return { rows, total: totals?.total ?? 0 };
  }
}
