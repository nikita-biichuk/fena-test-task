import { Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../../infrastructure/database';
import { admins, type AdminRow } from './admin-accounts.schema';

/** Admin queries. Only this module's service and seed touch the `admins` table. */
@Injectable()
export class AdminAccountsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByEmail(email: string): Promise<AdminRow | undefined> {
    const [row] = await this.database.db.select().from(admins).where(eq(admins.email, email));
    return row;
  }

  async findByIds(ids: readonly string[]): Promise<AdminRow[]> {
    if (ids.length === 0) return [];
    return this.database.db
      .select()
      .from(admins)
      .where(inArray(admins.id, [...ids]));
  }

  async findById(id: string): Promise<AdminRow | undefined> {
    const [row] = await this.database.db.select().from(admins).where(eq(admins.id, id));
    return row;
  }
}
