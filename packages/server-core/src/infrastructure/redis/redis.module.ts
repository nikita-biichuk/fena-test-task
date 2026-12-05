import { Global, Inject, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfig } from '../config';
import { redisConnectionOptions } from './connection';
import { REDIS_CLIENT } from './redis.constants';

/** Queues create their own connections. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [AppConfig],
      useFactory: (config: AppConfig): Redis => {
        const logger = new Logger('Redis');
        const client = new Redis({
          ...redisConnectionOptions(config.redisUrl),
          // Fail a command fast so a Redis outage shows up as a quick error, not a hung request. A
          // request makes up to three rate limit calls, so it can wait about three times this.
          commandTimeout: 2000,
          maxRetriesPerRequest: 1,
        });
        // ioredis keeps reconnecting by itself. Log the error, do not let it escape.
        client.on('error', (error) => logger.warn(`Redis error: ${error.message}`));
        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {}

  async onModuleDestroy(): Promise<void> {
    this.client.disconnect();
  }
}
