import { Injectable } from '@nestjs/common';
import { normalizeEmail } from '@fena-test-task/shared';
import { AdminsRepository } from './admins.repository';
import type { AdminRow } from './admins.schema';

/** An admin as other modules see them. */
export interface Admin {
  id: string;
  name: string;
  email: string;
}

/** Admins as other modules see them. Other modules call this, never the table. */
@Injectable()
export class AdminsService {
  constructor(private readonly repository: AdminsRepository) {}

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
}

function toAdmin(row: AdminRow): Admin {
  return { id: row.id, name: row.name, email: row.email };
}
