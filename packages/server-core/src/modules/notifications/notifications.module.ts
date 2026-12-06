import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { OutboxAnonymisationRepository } from './outbox/outbox-anonymisation.repository';
import { OutboxRepository } from './outbox/outbox.repository';
import { OutboxService } from './outbox/outbox.service';
import { TemplatesRepository } from './templates/templates.repository';
import { EmailTemplatesService } from './templates/templates.service';

@Module({
  imports: [AuditModule],
  providers: [
    OutboxRepository,
    OutboxAnonymisationRepository,
    OutboxService,
    TemplatesRepository,
    EmailTemplatesService,
  ],
  exports: [OutboxService, EmailTemplatesService, OutboxRepository],
})
export class NotificationsModule {}
