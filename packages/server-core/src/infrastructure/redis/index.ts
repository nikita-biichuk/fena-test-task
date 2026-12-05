// Public surface of the redis module.
/** Global module that provides the shared Redis client under `REDIS_CLIENT`. */
export { RedisModule } from './redis.module';
/** Injection token of the shared ioredis client. */
export { REDIS_CLIENT } from './redis.constants';
/** Turns a Redis URL into ioredis connection options. */
export { redisConnectionOptions } from './connection';
/** Rejects when a promise does not settle in time, so a hung dependency cannot hang a request. */
export { withTimeout } from './with-timeout';
