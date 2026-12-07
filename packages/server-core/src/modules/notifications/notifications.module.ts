import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { OutboxAnonymisationRepository } from './outbox/outbox-anonymisation.repository';
import { OutboxMaintenanceService } from './outbox/outbox-maintenance.service';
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
    OutboxMaintenanceService,
    TemplatesRepository,
    EmailTemplatesService,
  ],
  exports: [OutboxService, OutboxMaintenanceService, EmailTemplatesService, OutboxRepository],
})
export class NotificationsModule {}
