import { Injectable } from '@nestjs/common';
import { purgeInBatches, type PurgeLimits } from '../../../infrastructure/database';
import { OutboxRepository } from './outbox.repository';

/** Housekeeping for the outbox, run by the maintenance sweeper. */
@Injectable()
export class OutboxMaintenanceService {
  constructor(private readonly repository: OutboxRepository) {}

  /** Deletes rows sent more than `olderThanDays` ago; a failed or unsent row is never touched. */
  purgeSent(options: PurgeLimits & { olderThanDays: number }): Promise<number> {
    return purgeInBatches(
      (batchSize) => this.repository.purgeSentBatch(options.olderThanDays, batchSize),
      options,
    );
  }
}
