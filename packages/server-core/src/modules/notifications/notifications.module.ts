import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { OutboxRepository } from './outbox/outbox.repository';
import { OutboxService } from './outbox/outbox.service';
import { TemplatesRepository } from './templates/templates.repository';
import { EmailTemplatesService } from './templates/templates.service';

/** Email outbox and admin editable templates. Business code sends email through `OutboxService`. */
@Module({
  imports: [AuditModule],
  providers: [OutboxRepository, OutboxService, TemplatesRepository, EmailTemplatesService],
  exports: [OutboxService, EmailTemplatesService, OutboxRepository],
})
export class NotificationsModule {}
