import { Injectable, Logger } from '@nestjs/common';
import { IdempotencyService } from '../../infrastructure/idempotency';
import { AuthMaintenanceService } from '../auth';
import { OutboxMaintenanceService } from '../notifications';
import {
  LOGIN_TOKEN_RETENTION_DAYS,
  PURGE_BATCH_SIZE,
  PURGE_MAX_BATCHES,
  SENT_EMAIL_RETENTION_DAYS,
  SESSION_RETENTION_DAYS,
} from './domain/retention';

/** How many rows each purge deleted in one run. */
export interface MaintenanceCounts {
  sessions: number;
  loginTokens: number;
  sentEmails: number;
  idempotencyKeys: number;
}

const LIMITS = { batchSize: PURGE_BATCH_SIZE, maxBatches: PURGE_MAX_BATCHES };

/** Deletes rows nobody needs any more, each table through its owner's own purge. */
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly auth: AuthMaintenanceService,
    private readonly outbox: OutboxMaintenanceService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** A failing purge never stops the others; the first failure is thrown once they have all run. */
  async run(): Promise<MaintenanceCounts> {
    const failures: unknown[] = [];
    const attempt = async (name: string, purge: () => Promise<number>): Promise<number> => {
      try {
        return await purge();
      } catch (error) {
        this.logger.error(`Purge of ${name} failed: ${(error as Error).message}`);
        failures.push(error);
        return 0;
      }
    };

    const counts: MaintenanceCounts = {
      sessions: await attempt('sessions', () =>
        this.auth.purgeSessions({ ...LIMITS, olderThanDays: SESSION_RETENTION_DAYS }),
      ),
      loginTokens: await attempt('login tokens', () =>
        this.auth.purgeLoginTokens({ ...LIMITS, olderThanDays: LOGIN_TOKEN_RETENTION_DAYS }),
      ),
      sentEmails: await attempt('sent emails', () =>
        this.outbox.purgeSent({ ...LIMITS, olderThanDays: SENT_EMAIL_RETENTION_DAYS }),
      ),
      idempotencyKeys: await attempt('idempotency keys', () =>
        this.idempotency.purgeExpired(LIMITS),
      ),
    };
    this.logger.log(
      `Maintenance deleted ${counts.sessions} sessions, ${counts.loginTokens} login tokens, ` +
        `${counts.sentEmails} sent emails, ${counts.idempotencyKeys} idempotency keys`,
    );
    if (failures.length > 0) throw failures[0];
    return counts;
  }
}
