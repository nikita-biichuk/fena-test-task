import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit';
import { SettingsModule } from '../../settings';
import { NotificationsModule } from '../notifications.module';
import { DEFAULT_EMAIL_JOB_OPTIONS, EMAIL_JOB_OPTIONS } from './email-job';
import { EmailDeliveryService } from './email-delivery.service';
import { EmailProcessor } from './email.processor';
import { MailTransport } from './mail-transport';
import { OutboxRelayProcessor } from './outbox-relay.processor';
import { OutboxRelayService } from './outbox-relay.service';

/** Worker only: the email queue consumer, the outbox relay and the SMTP transport. */
@Module({
  imports: [NotificationsModule, AuditModule, SettingsModule],
  providers: [
    { provide: EMAIL_JOB_OPTIONS, useValue: DEFAULT_EMAIL_JOB_OPTIONS },
    MailTransport,
    EmailDeliveryService,
    OutboxRelayService,
    EmailProcessor,
    OutboxRelayProcessor,
  ],
  exports: [OutboxRelayService, EmailDeliveryService],
})
export class NotificationsJobsModule {}
