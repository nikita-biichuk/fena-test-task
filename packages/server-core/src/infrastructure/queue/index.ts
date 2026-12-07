/** Global module with the BullMQ producers. */
export { QueueModule } from './queue.module';
/** Worker only module with the runner that starts workers for the enabled queues. */
export { QueueWorkerModule } from './worker/queue-worker.module';
/** Gives out the BullMQ producer of a queue. */
export { QueuesService } from './queues.service';
/** Starts workers for the queues enabled by `WORKER_QUEUES`. */
export { WorkerRunner } from './worker/worker-runner.service';
/** Marks a provider as the consumer of one queue. */
export { QueueProcessor } from './worker/queue-processor';
/** What a queue processor implements. */
export type { QueueJobHandler } from './worker/queue-processor';
/** Injection token of the interval at which the worker registers its repeat schedules again. */
export { QUEUE_SCHEDULE_REFRESH_MS } from './queue.constants';
/** How many worker processes wrote a heartbeat to Redis recently. */
export { countLiveWorkers } from './worker/worker-heartbeat';
