import { Injectable } from '@nestjs/common';
import { purgeInBatches, type AgedPurgeOptions } from '../../infrastructure/database';
import { AuthRepository } from './auth.repository';

/** Housekeeping for the auth tables, run by the maintenance sweeper. */
@Injectable()
export class AuthMaintenanceService {
  constructor(private readonly repository: AuthRepository) {}

  /** Deletes sessions that expired or were revoked more than `olderThanDays` ago. */
  purgeSessions(options: AgedPurgeOptions): Promise<number> {
    return purgeInBatches(
      (batchSize) => this.repository.purgeSessionsBatch(options.olderThanDays, batchSize),
      options,
    );
  }

  /** Deletes login tokens that were used or expired more than `olderThanDays` ago. */
  purgeLoginTokens(options: AgedPurgeOptions): Promise<number> {
    return purgeInBatches(
      (batchSize) => this.repository.purgeLoginTokensBatch(options.olderThanDays, batchSize),
      options,
    );
  }
}
