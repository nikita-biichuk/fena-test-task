import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, type QueueJobHandler } from '../../../infrastructure/queue';
import type { RefundJobData } from '../processing/refund-job.scheduler';
import {
  RefundProcessingService,
  type RefundProcessResult,
} from '../processing/refund-processing.service';

/** Runs a refund job; the simulated outcome comes from the refund row, never the job data. */
@QueueProcessor(QUEUE_NAMES.refunds, { concurrency: 3 })
export class RefundProcessor implements QueueJobHandler {
  private readonly logger = new Logger(RefundProcessor.name);

  constructor(private readonly processing: RefundProcessingService) {}

  async process(job: Job<RefundJobData>): Promise<RefundProcessResult> {
    const result = await this.processing.process(job.data.refundId);
    this.logger.log(`Refund ${job.data.refundId}: ${result}`);
    return result;
  }
}
