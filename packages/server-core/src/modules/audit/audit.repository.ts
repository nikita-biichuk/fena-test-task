import { Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { DatabaseService } from '../database';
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
}
