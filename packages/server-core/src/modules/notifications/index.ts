/** Outbox and templates module, loaded by the api and the worker. */
export { NotificationsModule } from './notifications.module';
/** Worker only submodule: the email queue consumer and the outbox relay. */
export { NotificationsJobsModule } from './jobs/notifications-jobs.module';
/** Writes outbox rows, retries failed ones and lists them. */
export { OutboxService } from './outbox/outbox.service';
/** Deletes old sent outbox rows in small batches. */
export { OutboxMaintenanceService } from './outbox/outbox-maintenance.service';
/** 409 `EMAIL_RECIPIENT_DELETED`: the address belongs to a deleted account. */
export { EmailRecipientDeletedError } from './outbox/outbox.errors';
/** An outbox row as services see it. */
export type { OutboxEntry } from './outbox/outbox.service';
/** Reads, edits and resets email templates. */
export { EmailTemplatesService } from './templates/templates.service';
/** A template with its fixed variable list. */
export type { EmailTemplate } from './templates/templates.service';
/** Writes an outbox row with a plain database handle, for scripts. */
export { enqueueEmail } from './outbox/enqueue-email';
/** Injection token of the options every email job is added with. */
export { EMAIL_JOB_OPTIONS } from './jobs/email-job';
/** Sends one outbox row. A row that is not queued is never sent. */
export { EmailDeliveryService } from './jobs/email-delivery.service';
/** The SMTP transport, exported so tests can stub a failing send. */
export { MailTransport } from './jobs/mail-transport';
/** Moves pending outbox rows to the email queue and requeues stuck ones. */
export { OutboxRelayService } from './jobs/outbox-relay.service';
/** Inserts the default template of every email type that has none. */
export { seedEmailTemplates } from './notifications.seed';
