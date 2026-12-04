// Public surface of the notifications module.
/** Outbox and templates module, loaded by the api and the worker. */
export { NotificationsModule } from './notifications.module';
/** Worker only submodule: the email queue consumer and the outbox relay. */
export { NotificationsJobsModule } from './jobs/notifications-jobs.module';
/** Writes outbox rows, retries failed ones and lists them. */
export { OutboxService } from './outbox.service';
/** An outbox row as services see it. */
export type { OutboxEntry } from './outbox.service';
/** Reads, edits and resets email templates. */
export { EmailTemplatesService } from './templates.service';
/** A template with its fixed variable list. */
export type { EmailTemplate } from './templates.service';
/** Writes an outbox row with a plain database handle, for scripts. */
export { enqueueEmail } from './enqueue-email';
/** Input of an email to send. */
export type { EnqueueEmailInput } from './enqueue-email';
/** Renders a template the way a real email is rendered (escaped, raw HTML off, sanitised). */
export { renderEmail } from './domain/render-email';
/** A rendered email: subject, HTML and text. */
export type { RenderedEmail } from './domain/render-email';
/** Every outbox status. */
export { OUTBOX_STATUSES } from './domain/outbox-status';
/** One outbox status. */
export type { OutboxStatus } from './domain/outbox-status';
/** Injection token of the options every email job is added with. */
export { EMAIL_JOB_OPTIONS } from './jobs/email-job';
/** Default retry options of email jobs. */
export { DEFAULT_EMAIL_JOB_OPTIONS } from './jobs/email-job';
/** Sends one outbox row. A row that is not queued is never sent. */
export { EmailDeliveryService } from './jobs/email-delivery.service';
/** The SMTP transport, exported so tests can stub a failing send. */
export { MailTransport } from './jobs/mail-transport';
/** Moves pending outbox rows to the email queue and requeues stuck ones. */
export { OutboxRelayService } from './jobs/outbox-relay.service';
/** Inserts the default template of every email type that has none. */
export { seedEmailTemplates } from './notifications.seed';
