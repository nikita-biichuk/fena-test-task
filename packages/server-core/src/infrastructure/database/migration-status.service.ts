import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { DatabaseService } from './database.service';
import {
  DEFAULT_MIGRATIONS_FOLDER,
  pendingMigrations,
  readJournal,
  type JournalEntry,
} from './migration-journal';

const UNDEFINED_TABLE = '42P01';

/**
 * Compares the migrations the code ships with the ones the database has applied. Apps never
 * migrate on startup, so this is what stops a skipped or failed deploy step from serving a
 * half migrated schema behind green probes.
 */
@Injectable()
export class MigrationStatusService implements OnModuleInit {
  private readonly logger = new Logger(MigrationStatusService.name);
  private journal: JournalEntry[] | undefined;

  constructor(private readonly database: DatabaseService) {}

  /**
   * Refuses to start while a migration is missing, or when the journal that says which ones exist
   * is not shipped with the code. An unreachable database is left to the readiness probe.
   */
  async onModuleInit(): Promise<void> {
    this.journal = readJournal(DEFAULT_MIGRATIONS_FOLDER);
    let pending: string[];
    try {
      pending = await this.pending();
    } catch (error) {
      this.logger.warn(
        `Could not check the migrations: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    if (pending.length > 0) {
      throw new Error(
        `The database is missing ${pending.length} migration(s): ${pending.join(', ')}. Run \`pnpm db:migrate\` (or your deploy's migration step) before starting.`,
      );
    }
  }

  /** Tags of the migrations in the journal that the database has not applied. */
  async pending(): Promise<string[]> {
    const journal = (this.journal ??= readJournal(DEFAULT_MIGRATIONS_FOLDER));
    try {
      const { rows } = await this.database.pool.query<{ created_at: string }>(
        'select created_at from drizzle.__drizzle_migrations',
      );
      return pendingMigrations(
        journal,
        rows.map((row) => Number(row.created_at)),
      );
    } catch (error) {
      // A database that was never migrated has no bookkeeping table: everything is pending.
      if ((error as { code?: string }).code === UNDEFINED_TABLE) {
        return journal.map((entry) => entry.tag);
      }
      throw error;
    }
  }
}
