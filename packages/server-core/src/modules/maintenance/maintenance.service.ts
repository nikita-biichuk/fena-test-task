import { Injectable, Logger } from '@nestjs/common';
import { IdempotencyService } from '../../infrastructure/idempotency';
import { scrubEmails } from '../../infrastructure/logging';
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
    const failedNames = new Set<string>();
    const attempt = async (name: string, purge: () => Promise<number>): Promise<number> => {
      try {
        return await purge();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Purge of ${name} failed: ${scrubEmails(message)}`);
        failures.push(error);
        failedNames.add(name);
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
    const summary = (name: string, count: number) =>
      failedNames.has(name) ? `${name} failed` : `deleted ${count} ${name}`;
    this.logger.log(
      `Maintenance: ${[
        summary('sessions', counts.sessions),
        summary('login tokens', counts.loginTokens),
        summary('sent emails', counts.sentEmails),
        summary('idempotency keys', counts.idempotencyKeys),
      ].join(', ')}`,
    );
    if (failures.length > 0) throw failures[0];
    return counts;
  }
}
