/** Injection token: how often the worker registers its repeat schedules again, in milliseconds. */
export const QUEUE_SCHEDULE_REFRESH_MS = Symbol('QUEUE_SCHEDULE_REFRESH_MS');

/** Default of `QUEUE_SCHEDULE_REFRESH_MS`: shorter than the 30 s sweeper, so a flush heals fast. */
export const DEFAULT_SCHEDULE_REFRESH_MS = 15_000;
