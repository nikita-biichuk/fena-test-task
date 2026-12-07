import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { DatabaseService, MigrationStatusService } from '../database';
import { countLiveWorkers } from '../queue';
import { REDIS_CLIENT, withTimeout } from '../redis';

const CHECK_TIMEOUT_MS = 2000;

type DependencyStatus = 'up' | 'down';

export interface Readiness {
  postgres: DependencyStatus;
  redis: DependencyStatus;
  /** `unknown` while Postgres is down: the outage is already named, and nothing can be compared. */
  migrations: DependencyStatus | 'unknown';
}

@Injectable()
export class HealthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly migrations: MigrationStatusService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /** Each probe has a short timeout, so a hung dependency reads as down. */
  async check(): Promise<Readiness> {
    const [postgres, redis] = await Promise.all([
      probe(() => this.database.pool.query('select 1')),
      probe(() => this.redis.ping()),
    ]);
    // Postgres is up, so a failure here is a schema that is behind (or lost its bookkeeping table).
    const migrations = postgres === 'down' ? 'unknown' : await probe(() => this.assertMigrated());
    return { postgres, redis, migrations };
  }

  /** Worker processes with a fresh heartbeat; throws when Redis does not answer. */
  liveWorkers(): Promise<number> {
    return withTimeout(countLiveWorkers(this.redis), CHECK_TIMEOUT_MS, 'timeout');
  }

  private async assertMigrated(): Promise<void> {
    const pending = await this.migrations.pending();
    if (pending.length > 0) throw new Error(`Pending migrations: ${pending.join(', ')}`);
  }
}

async function probe(fn: () => Promise<unknown>): Promise<DependencyStatus> {
  try {
    await withTimeout(fn(), CHECK_TIMEOUT_MS, 'timeout');
    return 'up';
  } catch {
    return 'down';
  }
}
