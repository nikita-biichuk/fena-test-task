import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../../infrastructure/database';
import { emailTemplates, type EmailTemplateRow } from '../notifications.schema';

/** Template queries. Uses the current transaction when there is one. */
@Injectable()
export class TemplatesRepository {
  constructor(private readonly database: DatabaseService) {}

  findAll(): Promise<EmailTemplateRow[]> {
    return this.database.db.select().from(emailTemplates);
  }

  async findForUpdate(type: string): Promise<EmailTemplateRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.type, type))
      .for('update');
    return row;
  }

  async upsert(
    type: string,
    template: { subject: string; bodyMarkdown: string },
    updatedBy: string | null,
  ): Promise<void> {
    await this.database.db
      .insert(emailTemplates)
      .values({ type, ...template, updatedBy })
      .onConflictDoUpdate({
        target: emailTemplates.type,
        set: { ...template, updatedBy, updatedAt: new Date() },
      });
  }
}
