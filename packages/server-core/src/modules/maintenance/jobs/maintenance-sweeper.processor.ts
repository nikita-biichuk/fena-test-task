import { Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, QueuesService, type QueueJobHandler } from '../../../infrastructure/queue';
import { MAINTENANCE_SWEEPER_INTERVAL_MS } from '../domain/retention';
import { MaintenanceService } from '../maintenance.service';

/** Deletes old sessions, login tokens, sent emails and expired idempotency keys, every hour. */
@QueueProcessor(QUEUE_NAMES.maintenanceSweeper)
export class MaintenanceSweeperProcessor implements QueueJobHandler {
  private readonly logger = new Logger(MaintenanceSweeperProcessor.name);

  constructor(
    private readonly maintenance: MaintenanceService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.maintenance.run();
  }

  /** Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    await this.queues.upsertRepeat(
      QUEUE_NAMES.maintenanceSweeper,
      'maintenance-sweeper',
      MAINTENANCE_SWEEPER_INTERVAL_MS,
      'sweep',
    );
    this.logger.debug(`Maintenance sweeper scheduled every ${MAINTENANCE_SWEEPER_INTERVAL_MS} ms`);
  }
}
