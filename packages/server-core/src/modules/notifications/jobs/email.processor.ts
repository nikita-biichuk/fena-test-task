import { Inject } from '@nestjs/common';
import type { Job, JobsOptions } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, type QueueJobHandler } from '../../../infrastructure/queue';
import {
  EMAIL_JOB_OPTIONS,
  emailBackoffStrategy,
  retryDelayMs,
  type EmailJobData,
} from './email-job';
import { EmailDeliveryService, type DeliveryResult } from './email-delivery.service';

@QueueProcessor(QUEUE_NAMES.email, { concurrency: 5, backoffStrategy: emailBackoffStrategy })
export class EmailProcessor implements QueueJobHandler {
  constructor(
    private readonly delivery: EmailDeliveryService,
    @Inject(EMAIL_JOB_OPTIONS) private readonly jobOptions: JobsOptions,
  ) {}

  async process(job: Job<EmailJobData>): Promise<DeliveryResult> {
    try {
      return await this.delivery.deliver(job.data.outboxId);
    } catch (error) {
      const attempts = job.opts.attempts ?? this.jobOptions.attempts ?? 1;
      // attemptsMade counts failures only. attemptsStarted also counts a stalled job picked up
      // again, which would mark the row failed before BullMQ has used every retry.
      const isLastAttempt = job.attemptsMade + 1 >= attempts;
      await this.delivery.recordFailure(
        job.data.outboxId,
        error instanceof Error ? error : new Error(String(error)),
        isLastAttempt,
        retryDelayMs(job.opts.backoff ?? this.jobOptions.backoff, job.attemptsMade + 1),
      );
      throw error;
    }
  }
}
