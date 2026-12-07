import { Injectable, Logger } from '@nestjs/common';
import { IdempotencyService } from '../../infrastructure/idempotency';
import { scrubEmails } from '../../infrastructure/logging';
import { AuthMaintenanceService } from '../auth';
import { OutboxMaintenanceService } from '../notifications';
import { TicketAnonymisationService } from '../tickets';
import {
  LOGIN_TOKEN_RETENTION_DAYS,
  PURGE_BATCH_SIZE,
  PURGE_MAX_BATCHES,
  CLOSED_TICKET_RETENTION_DAYS,
  SENT_EMAIL_RETENTION_DAYS,
  SESSION_RETENTION_DAYS,
} from './domain/retention';

/** How many rows each purge deleted in one run. */
export interface MaintenanceCounts {
  sessions: number;
  loginTokens: number;
  sentEmails: number;
  idempotencyKeys: number;
  closedTickets: number;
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
    private readonly tickets: TicketAnonymisationService,
  ) {}

  /** A failing purge never stops the others; the first failure is thrown once they have all run. */
  async run(): Promise<MaintenanceCounts> {
    const counts: MaintenanceCounts = {
      sessions: 0,
      loginTokens: 0,
      sentEmails: 0,
      idempotencyKeys: 0,
      closedTickets: 0,
    };
    const failures: { name: string; error: unknown }[] = [];
    for (const { key, name, purge } of this.purges()) {
      try {
        counts[key] = await purge();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Purge of ${name} failed: ${scrubEmails(message)}`);
        failures.push({ name, error });
      }
    }
    const summary = this.purges().map(({ key, name }) =>
      failures.some((failure) => failure.name === name)
        ? `${name} failed`
        : `deleted ${counts[key]} ${name}`,
    );
    this.logger.log(`Maintenance: ${summary.join(', ')}`);
    if (failures[0]) throw failures[0].error;
    return counts;
  }

  private purges(): { key: keyof MaintenanceCounts; name: string; purge: () => Promise<number> }[] {
    return [
      {
        key: 'sessions',
        name: 'sessions',
        purge: () => this.auth.purgeSessions({ ...LIMITS, olderThanDays: SESSION_RETENTION_DAYS }),
      },
      {
        key: 'loginTokens',
        name: 'login tokens',
        purge: () =>
          this.auth.purgeLoginTokens({ ...LIMITS, olderThanDays: LOGIN_TOKEN_RETENTION_DAYS }),
      },
      {
        key: 'sentEmails',
        name: 'sent emails',
        purge: () => this.outbox.purgeSent({ ...LIMITS, olderThanDays: SENT_EMAIL_RETENTION_DAYS }),
      },
      {
        key: 'idempotencyKeys',
        name: 'idempotency keys',
        purge: () => this.idempotency.purgeExpired(LIMITS),
      },
      {
        key: 'closedTickets',
        name: 'closed tickets (anonymised)',
        purge: () =>
          this.tickets.anonymiseClosed({ ...LIMITS, olderThanDays: CLOSED_TICKET_RETENTION_DAYS }),
      },
    ];
  }
}
