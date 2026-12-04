// Public surface of the queue module.
/** Global module with BullMQ producers and the worker runner. */
export { QueueModule } from './queue.module';
/** Gives out the BullMQ producer of a queue. */
export { QueuesService } from './queues.service';
/** Starts workers for the queues enabled by `WORKER_QUEUES`. */
export { WorkerRunner } from './worker-runner.service';
/** Marks a provider as the consumer of one queue. */
export { QueueProcessor } from './queue-processor';
/** What a queue processor implements. */
export type { QueueJobHandler } from './queue-processor';
/** Injection token of the interval at which the worker registers its repeat schedules again. */
export { QUEUE_SCHEDULE_REFRESH_MS } from './queue.constants';
