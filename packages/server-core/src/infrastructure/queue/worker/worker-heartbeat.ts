import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { WorkerConfig } from '../../config';
import { redisConnectionOptions } from '../../redis';
import {
  WORKER_HEARTBEAT_INTERVAL_MS,
  WORKER_HEARTBEAT_PREFIX,
  WORKER_HEARTBEAT_TTL_SECONDS,
} from '../queue.constants';

/**
 * Proves the worker's own Redis connection works: a key that expires on its own, so a worker
 * that died or lost Redis stops being counted without anyone cleaning up. The api reads it
 * (`countLiveWorkers`); the worker opens no port.
 */
@Injectable()
export class WorkerHeartbeat implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WorkerHeartbeat.name);
  private readonly key = `${WORKER_HEARTBEAT_PREFIX}${randomUUID()}`;
  private client: Redis | undefined;
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly config: WorkerConfig) {}

  async onApplicationBootstrap(): Promise<void> {
    this.client = new Redis({
      ...redisConnectionOptions(this.config.redisUrl),
      // Fail a beat fast: the next one is a few seconds away, and a missed key is the signal.
      commandTimeout: 2000,
      maxRetriesPerRequest: 1,
    });
    this.client.on('error', (error) => this.logger.warn(`Heartbeat Redis error: ${error.message}`));
    await this.beat();
    this.timer = setInterval(() => void this.beat(), WORKER_HEARTBEAT_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    // A clean stop removes the key, so a deploy never looks like a crash for the length of the TTL.
    await this.client?.del(this.key).catch(() => undefined);
    this.client?.disconnect();
  }

  private async beat(): Promise<void> {
    try {
      await this.client?.set(this.key, String(Date.now()), 'EX', WORKER_HEARTBEAT_TTL_SECONDS);
    } catch (error) {
      this.logger.warn(
        `Heartbeat not written: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

/** How many workers wrote a heartbeat within its lifetime. */
export async function countLiveWorkers(redis: Redis): Promise<number> {
  let cursor = '0';
  let found = 0;
  do {
    const [next, keys] = await redis.scan(
      cursor,
      'MATCH',
      `${WORKER_HEARTBEAT_PREFIX}*`,
      'COUNT',
      100,
    );
    found += keys.length;
    cursor = next;
  } while (cursor !== '0');
  return found;
}
