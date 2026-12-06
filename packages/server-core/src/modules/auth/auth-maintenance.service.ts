import { Injectable } from '@nestjs/common';
import { purgeInBatches, type PurgeLimits } from '../../infrastructure/database';
import { AuthRepository } from './auth.repository';

/** What one purge needs: how old a row must be and how much one run may delete. */
export interface AuthPurgeOptions extends PurgeLimits {
  olderThanDays: number;
}

/** Housekeeping for the auth tables, run by the maintenance sweeper. */
@Injectable()
export class AuthMaintenanceService {
  constructor(private readonly repository: AuthRepository) {}

  /** Deletes sessions that expired or were revoked more than `olderThanDays` ago. */
  purgeSessions(options: AuthPurgeOptions): Promise<number> {
    return purgeInBatches(
      (batchSize) => this.repository.purgeSessionsBatch(options.olderThanDays, batchSize),
      options,
    );
  }

  /** Deletes login tokens that were used or expired more than `olderThanDays` ago. */
  purgeLoginTokens(options: AuthPurgeOptions): Promise<number> {
    return purgeInBatches(
      (batchSize) => this.repository.purgeLoginTokensBatch(options.olderThanDays, batchSize),
      options,
    );
  }
}
