import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../../infrastructure/idempotency';
import { AuthCoreModule } from '../../auth';
import { NotificationsModule } from '../../notifications';
import { TicketsCoreModule } from '../../tickets';
import { MaintenanceService } from '../maintenance.service';
import { MaintenanceSweeperProcessor } from './maintenance-sweeper.processor';

@Module({
  imports: [AuthCoreModule, IdempotencyModule, NotificationsModule, TicketsCoreModule],
  providers: [MaintenanceService, MaintenanceSweeperProcessor],
})
export class MaintenanceJobsModule {}
