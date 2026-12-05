import { Injectable } from '@nestjs/common';
import { normalizeEmail } from '@fena-test-task/shared';
import { AdminAccountsRepository } from './admin-accounts.repository';
import type { AdminRow } from './admin-accounts.schema';

export interface Admin {
  id: string;
  name: string;
  email: string;
}

@Injectable()
export class AdminAccountsService {
  constructor(private readonly repository: AdminAccountsRepository) {}

  async findByEmail(email: string): Promise<Admin | null> {
    const row = await this.repository.findByEmail(normalizeEmail(email));
    return row ? toAdmin(row) : null;
  }

  async findById(id: string): Promise<Admin | null> {
    const row = await this.repository.findById(id);
    return row ? toAdmin(row) : null;
  }

  async findManyByIds(ids: readonly string[]): Promise<Admin[]> {
    return (await this.repository.findByIds([...new Set(ids)])).map(toAdmin);
  }
}

function toAdmin(row: AdminRow): Admin {
  return { id: row.id, name: row.name, email: row.email };
}
