import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { DatabaseService } from '../database';
import { REDIS_CLIENT, withTimeout } from '../redis';

const CHECK_TIMEOUT_MS = 2000;

/** Result of probing one dependency. */
export type DependencyStatus = 'up' | 'down';

/** Result of the readiness probe: each dependency by name. */
export interface Readiness {
  postgres: DependencyStatus;
  redis: DependencyStatus;
}

/** Probes the dependencies the API cannot work without. */
@Injectable()
export class HealthService {
  constructor(
    private readonly database: DatabaseService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  /** Asks Postgres and Redis, each with a short timeout, so a hung dependency reads as down. */
  async check(): Promise<Readiness> {
    const [postgres, redis] = await Promise.all([
      probe(() => this.database.pool.query('select 1')),
      probe(() => this.redis.ping()),
    ]);
    return { postgres, redis };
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
