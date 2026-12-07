import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../../infrastructure/idempotency';
import { AuthCoreModule } from '../../auth';
import { NotificationsModule } from '../../notifications';
import { MaintenanceService } from '../maintenance.service';
import { MaintenanceSweeperProcessor } from './maintenance-sweeper.processor';

@Module({
  imports: [AuthCoreModule, IdempotencyModule, NotificationsModule],
  providers: [MaintenanceService, MaintenanceSweeperProcessor],
})
export class MaintenanceJobsModule {}
