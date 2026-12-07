import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { SecurityModule } from '../../infrastructure/security';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { NotificationsModule } from '../notifications';
import { OrdersModule } from '../orders';
import { TicketsAdminService } from './tickets-admin.service';
import { TicketsCoreModule } from './tickets-core.module';
import { TicketsController } from './tickets.controller';
import { DEFAULT_TICKET_RATE_LIMITS, TICKET_RATE_LIMITS } from './tickets.limits';
import { TicketsService } from './tickets.service';

/** The ticket route and the admin's reads and writes; the admin controller is in `admin/tickets`. */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CustomersModule,
    IdempotencyModule,
    NotificationsModule,
    OrdersModule,
    SecurityModule,
    TicketsCoreModule,
  ],
  controllers: [TicketsController],
  providers: [
    TicketsService,
    TicketsAdminService,
    { provide: TICKET_RATE_LIMITS, useValue: DEFAULT_TICKET_RATE_LIMITS },
  ],
  exports: [TicketsAdminService],
})
export class TicketsModule {}
