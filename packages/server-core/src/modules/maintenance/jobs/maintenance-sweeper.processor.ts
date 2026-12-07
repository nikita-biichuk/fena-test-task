import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, QueuesService, type QueueJobHandler } from '../../../infrastructure/queue';
import { MAINTENANCE_SWEEPER_INTERVAL_MS } from '../domain/retention';
import { MaintenanceService } from '../maintenance.service';

/** Deletes old sessions, login tokens, sent emails and expired idempotency keys, every hour. */
@QueueProcessor(QUEUE_NAMES.maintenanceSweeper)
export class MaintenanceSweeperProcessor implements QueueJobHandler {
  constructor(
    private readonly maintenance: MaintenanceService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.maintenance.run();
  }

  /** Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    await this.queues.scheduleEvery(
      QUEUE_NAMES.maintenanceSweeper,
      MAINTENANCE_SWEEPER_INTERVAL_MS,
      'sweep',
    );
  }
}
