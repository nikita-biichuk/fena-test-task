import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES, type EmailType } from '@fena-test-task/shared';
import { AuditService } from '../../audit';
import { TransactionRunner } from '../../../infrastructure/database';
import { scrubEmails } from '../../../infrastructure/logging';
import { QueuesService } from '../../../infrastructure/queue';
import { SettingsService } from '../../settings';
import { secretVariableNames } from '../domain/email-variables';
import { renderEmail } from '../domain/render-email';
import type { OutboxRow } from '../notifications.schema';
import { outboxTargetOf } from '../outbox/outbox-target';
import { OutboxRepository } from '../outbox/outbox.repository';
import { EmailTemplatesService } from '../templates/templates.service';
import type { DeadLetterData } from './email-job';
import { MailTransport } from './mail-transport';

const MAX_ERROR_LENGTH = 500;

export type DeliveryResult = 'sent' | 'skipped';

/** Idempotent: a row that is not `queued` is never sent. */
@Injectable()
export class EmailDeliveryService {
  private readonly logger = new Logger(EmailDeliveryService.name);

  constructor(
    private readonly outbox: OutboxRepository,
    private readonly templates: EmailTemplatesService,
    private readonly settings: SettingsService,
    private readonly transport: MailTransport,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly queues: QueuesService,
  ) {}

  /** Throws when the send fails, so the queue retries with backoff. */
  async deliver(outboxId: string): Promise<DeliveryResult> {
    const started = await this.outbox.startAttempt(outboxId);
    if (!started) {
      this.logger.log(`Outbox row ${outboxId} is not queued, nothing to send`);
      return 'skipped';
    }
    const { emailFailureRate, supportEmail } = await this.settings.getAll();
    const row = started.renderedAt ? started : await this.render(started, supportEmail);
    if (!row) {
      this.logger.log(`Outbox row ${outboxId} ended while it was rendered, nothing to send`);
      return 'skipped';
    }

    // Simulated failures (the `emailFailureRate` setting) happen before SMTP, so retries and the
    // dead letter queue can be exercised.
    if (emailFailureRate > 0 && Math.random() < emailFailureRate) {
      throw new Error('Simulated email failure (emailFailureRate setting)');
    }

    // The footer keeps the address of the first attempt (the rendering is stored); the Reply-To is
    // the current one, so a reply always reaches the inbox the admin set last.
    await this.transport.send({
      to: row.toEmail,
      replyTo: supportEmail,
      subject: row.subject as string,
      html: row.bodyHtml as string,
      text: row.bodyText as string,
      outboxId: row.id,
    });

    await this.transactions.run(async () => {
      if (!(await this.outbox.markSent(row.id, secretVariableNames(row.type as EmailType)))) {
        this.logger.warn(`Email ${row.id} was sent but its row is no longer queued or pending`);
        return;
      }
      await this.audit.record({
        action: 'notification.email_sent',
        actor: { type: 'system' },
        target: outboxTargetOf(row) ?? { type: 'email', id: row.id },
        metadata: { attempt: row.attempts, emailType: row.type },
      });
    });
    this.logger.log(`Email ${row.id} (${row.type}) sent`);
    return 'sent';
  }

  /**
   * Records a failed attempt; after the last one the row is `failed` and dead lettered. Before it,
   * `retryInMs` is the wait until the next attempt, which the relay's stuck timer must not count.
   */
  async recordFailure(
    outboxId: string,
    error: Error,
    isLastAttempt: boolean,
    retryInMs = 0,
  ): Promise<void> {
    // SMTP replies name the rejected recipient: scrub before the text is stored, audited or logged.
    const message = scrubEmails(error.message).slice(0, MAX_ERROR_LENGTH);
    if (!isLastAttempt) {
      await this.outbox.recordError(outboxId, message, retryInMs);
      return;
    }
    const failed = await this.transactions.run(async () => {
      const row = await this.outbox.markFailed(outboxId, message);
      if (!row) return undefined;
      await this.audit.record({
        action: 'notification.email_failed',
        outcome: 'failure',
        actor: { type: 'system' },
        target: outboxTargetOf(row) ?? { type: 'email', id: row.id },
        metadata: { attempt: row.attempts, error: message },
      });
      return row;
    });
    if (!failed) return;
    const entry: DeadLetterData = {
      outboxId,
      error: message,
      attempts: failed.attempts,
      ...(failed.requestId ? { requestId: failed.requestId } : {}),
    };
    try {
      await this.queues
        .get(QUEUE_NAMES.emailDlq)
        .add('dead-letter', entry, { jobId: `${outboxId}-${Date.now()}` });
    } catch (dlqError) {
      // The outbox row is the record. A missing dead letter entry only costs visibility.
      this.logger.error(
        `Could not add ${outboxId} to the dead letter queue: ${(dlqError as Error).message}`,
      );
    }
    this.logger.error(
      `Email ${outboxId} failed for good after ${failed.attempts} attempts: ${message}`,
    );
  }

  private async render(row: OutboxRow, supportEmail: string): Promise<OutboxRow | null> {
    const template = await this.templates.get(row.type as EmailType);
    const rendered = renderEmail(template, row.variables, supportEmail);
    // The first attempt to store wins. A concurrent attempt re-reads what was stored.
    const stored = await this.outbox.storeRendering(row.id, row.toEmail, rendered);
    if (stored) return stored;
    const current = await this.outbox.findById(row.id);
    // An account deletion ends a row that was not sent yet (and changes its recipient), and nobody
    // is left to send it to.
    if (current?.status !== 'queued') return null;
    if (!current.renderedAt) throw new Error(`Outbox row ${row.id} could not be rendered`);
    return current;
  }
}
