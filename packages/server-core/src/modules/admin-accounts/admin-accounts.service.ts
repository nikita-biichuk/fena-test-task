import { Injectable } from '@nestjs/common';
import { normalizeEmail } from '@fena-test-task/shared';
import { AdminAccountsRepository } from './admin-accounts.repository';
import type { AdminRow } from './admin-accounts.schema';

/** An admin as other modules see them. */
export interface Admin {
  id: string;
  name: string;
  email: string;
}

/** Admins as other modules see them. Other modules call this, never the table. */
@Injectable()
export class AdminAccountsService {
  constructor(private readonly repository: AdminAccountsRepository) {}

  /** Finds an admin by email, ignoring case and surrounding spaces. */
  async findByEmail(email: string): Promise<Admin | null> {
    const row = await this.repository.findByEmail(normalizeEmail(email));
    return row ? toAdmin(row) : null;
  }

  /** Finds an admin by ID. */
  async findById(id: string): Promise<Admin | null> {
    const row = await this.repository.findById(id);
    return row ? toAdmin(row) : null;
  }

  /** Finds several admins in one query, for labels in lists. Unknown IDs are left out. */
  async findManyByIds(ids: readonly string[]): Promise<Admin[]> {
    return (await this.repository.findByIds([...new Set(ids)])).map(toAdmin);
  }
}

function toAdmin(row: AdminRow): Admin {
  return { id: row.id, name: row.name, email: row.email };
}
