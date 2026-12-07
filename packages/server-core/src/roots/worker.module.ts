import { Module } from '@nestjs/common';
import { AuditModule } from '../modules/audit';
import { ConfigModule } from '../infrastructure/config';
import { DatabaseModule } from '../infrastructure/database';
import { LoggingModule } from '../infrastructure/logging';
import { MaintenanceJobsModule } from '../modules/maintenance';
import { NotificationsJobsModule, NotificationsModule } from '../modules/notifications';
import { OrdersJobsModule } from '../modules/orders';
import { QueueModule, QueueWorkerModule } from '../infrastructure/queue';
import { RefundsJobsModule } from '../modules/refunds';
import { SettingsModule } from '../modules/settings';

/** The only place that loads job submodules. */
@Module({
  imports: [
    ConfigModule.forWorker(),
    LoggingModule,
    DatabaseModule,
    QueueModule,
    QueueWorkerModule,
    AuditModule,
    SettingsModule,
    NotificationsModule,
    NotificationsJobsModule,
    OrdersJobsModule,
    RefundsJobsModule,
    MaintenanceJobsModule,
  ],
})
export class WorkerModule {}
