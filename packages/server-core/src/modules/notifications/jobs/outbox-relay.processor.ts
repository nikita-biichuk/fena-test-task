import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueuesService, QueueProcessor, type QueueJobHandler } from '../../../infrastructure/queue';
import { OUTBOX_RELAY_INTERVAL_MS, OutboxRelayService } from './outbox-relay.service';

/** The repeat schedule lives in Redis and is the same for every worker. */
@QueueProcessor(QUEUE_NAMES.outboxRelay)
export class OutboxRelayProcessor implements QueueJobHandler {
  constructor(
    private readonly relay: OutboxRelayService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.relay.run();
  }

  /** Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    await this.queues.scheduleEvery(QUEUE_NAMES.outboxRelay, OUTBOX_RELAY_INTERVAL_MS, 'relay');
  }
}
