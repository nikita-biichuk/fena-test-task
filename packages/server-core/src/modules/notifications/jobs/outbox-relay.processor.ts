import { Logger } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueuesService, QueueProcessor, type QueueJobHandler } from '../../queue';
import { OUTBOX_RELAY_INTERVAL_MS } from './email-job';
import { OutboxRelayService } from './outbox-relay.service';

/** Runs the relay every few seconds. The repeat schedule lives in Redis and is the same for every worker. */
@QueueProcessor(QUEUE_NAMES.outboxRelay)
export class OutboxRelayProcessor implements QueueJobHandler {
  private readonly logger = new Logger(OutboxRelayProcessor.name);

  constructor(
    private readonly relay: OutboxRelayService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.relay.run();
  }

  /** Registers the repeating job. Safe to run on every worker start: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    const options: JobsOptions = { removeOnComplete: true, removeOnFail: 100 };
    await this.queues
      .get(QUEUE_NAMES.outboxRelay)
      .upsertJobScheduler(
        'outbox-relay',
        { every: OUTBOX_RELAY_INTERVAL_MS },
        { name: 'relay', opts: options },
      );
    this.logger.log(`Outbox relay scheduled every ${OUTBOX_RELAY_INTERVAL_MS} ms`);
  }
}
