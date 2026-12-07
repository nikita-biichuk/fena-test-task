export const QUEUE_SCHEDULE_REFRESH_MS = Symbol('QUEUE_SCHEDULE_REFRESH_MS');

/** Shorter than the 30 s sweeper, so a Redis flush heals fast. */
export const DEFAULT_SCHEDULE_REFRESH_MS = 15_000;

/** The sweepers cover a job that is slow or lost. */
export const ADD_TIMEOUT_MS = 2000;

/** Key prefix of the worker heartbeats in Redis, one key per worker process. */
export const WORKER_HEARTBEAT_PREFIX = 'fena:worker-heartbeat:';

export const WORKER_HEARTBEAT_INTERVAL_MS = 10_000;

/** Three missed beats before a worker stops counting, so one slow Redis answer never alarms. */
export const WORKER_HEARTBEAT_TTL_SECONDS = 30;
