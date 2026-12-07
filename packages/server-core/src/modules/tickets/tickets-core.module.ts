import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { TicketAnonymisationService } from './ticket-anonymisation.service';
import { TicketsRepository } from './tickets.repository';

/** No HTTP, Redis or auth, so the maintenance sweeper in the worker and the account deletion can load it. */
@Module({
  imports: [AuditModule],
  providers: [TicketsRepository, TicketAnonymisationService],
  exports: [TicketsRepository, TicketAnonymisationService],
})
export class TicketsCoreModule {}
