import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { OutboxRepository } from './outbox.repository';
import { OutboxService } from './outbox.service';
import { TemplatesRepository } from './templates.repository';
import { EmailTemplatesService } from './templates.service';

/** Email outbox and admin editable templates. Business code sends email through `OutboxService`. */
@Module({
  imports: [AuditModule],
  providers: [OutboxRepository, OutboxService, TemplatesRepository, EmailTemplatesService],
  exports: [OutboxService, EmailTemplatesService, OutboxRepository],
})
export class NotificationsModule {}
