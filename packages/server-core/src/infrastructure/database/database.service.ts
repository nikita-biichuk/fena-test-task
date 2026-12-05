import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { AppConfig } from '../config';
import { createDatabase, createPool } from './client';
import type { Database } from './database.types';
import { transactionStorage } from './transaction/transaction-context';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  readonly pool: Pool;
  readonly root: NodePgDatabase;

  constructor(config: AppConfig) {
    this.pool = createPool(config.databaseUrl);
    // An idle client can error when Postgres restarts. Log it, do not crash the process.
    this.pool.on('error', (error) =>
      this.logger.error(`Idle database client error: ${error.message}`),
    );
    this.root = createDatabase(this.pool);
  }

  /** The open transaction if there is one, else the pool. */
  get db(): Database {
    return transactionStorage.getStore()?.tx ?? this.root;
  }

  get inTransaction(): boolean {
    return transactionStorage.getStore() !== undefined;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
