import { Injectable, SetMetadata } from '@nestjs/common';
import type { Job } from 'bullmq';

/** Metadata key under which `@QueueProcessor` stores its queue name. */
export const QUEUE_PROCESSOR_METADATA = 'fena-test-task:queue-processor';

/** Options of a queue processor. */
export interface QueueProcessorOptions {
  /** How many jobs of this queue one worker instance runs at the same time. Default 1. */
  concurrency?: number;
}

/** What a class marked with `@QueueProcessor` implements. */
export interface QueueJobHandler {
  /**
   * Handles one job. Must be idempotent: delivery is at least once. `token` is the worker's lock
   * on the job, which a handler needs to move its own job back to delayed.
   */
  process(job: Job, token?: string): Promise<unknown>;
  /**
   * Runs after this worker starts consuming the queue and then on the worker's refresh timer, to
   * register a repeatable job. Must be idempotent: Redis may have lost the schedule meanwhile.
   */
  setup?(): Promise<void>;
}

/**
 * Marks a provider as the consumer of one queue. The worker starts a BullMQ worker for it only
 * when the queue is enabled by `WORKER_QUEUES`, so the API never consumes anything.
 */
export function QueueProcessor(queue: string, options: QueueProcessorOptions = {}): ClassDecorator {
  return (target) => {
    Injectable()(target);
    SetMetadata(QUEUE_PROCESSOR_METADATA, { queue, options })(target);
  };
}
