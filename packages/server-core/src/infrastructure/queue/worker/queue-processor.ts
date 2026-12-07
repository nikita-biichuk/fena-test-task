import { Injectable, SetMetadata } from '@nestjs/common';
import type { Job } from 'bullmq';

export const QUEUE_PROCESSOR_METADATA = 'fena-test-task:queue-processor';

export interface QueueProcessorOptions {
  /** Default 1. */
  concurrency?: number;
  /** Milliseconds to wait before attempt `attemptsMade + 1`, for jobs whose backoff type BullMQ does not know. */
  backoffStrategy?: (attemptsMade: number) => number;
}

export interface QueueJobHandler {
  /** Must be idempotent (delivery is at least once); `token` is the worker's lock on the job. */
  process(job: Job, token?: string): Promise<unknown>;
  /** Must be idempotent: Redis may have lost the schedule meanwhile. */
  setup?(): Promise<void>;
}

/** The API never consumes anything: a worker starts only for a queue enabled by `WORKER_QUEUES`. */
export function QueueProcessor(queue: string, options: QueueProcessorOptions = {}): ClassDecorator {
  return (target) => {
    Injectable()(target);
    SetMetadata(QUEUE_PROCESSOR_METADATA, { queue, options })(target);
  };
}
