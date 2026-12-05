export const QUEUE_SCHEDULE_REFRESH_MS = Symbol('QUEUE_SCHEDULE_REFRESH_MS');

/** Shorter than the 30 s sweeper, so a Redis flush heals fast. */
export const DEFAULT_SCHEDULE_REFRESH_MS = 15_000;

/** The sweepers cover a job that is slow or lost. */
export const ADD_TIMEOUT_MS = 2000;
