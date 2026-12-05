import { Module } from '@nestjs/common';
import { AuditModule } from '../modules/audit';
import { ConfigModule } from '../infrastructure/config';
import { DatabaseModule } from '../infrastructure/database';
import { LoggingModule } from '../infrastructure/logging';
import { NotificationsJobsModule, NotificationsModule } from '../modules/notifications';
import { OrdersJobsModule } from '../modules/orders';
import { QueueModule } from '../infrastructure/queue';
import { RefundsJobsModule } from '../modules/refunds';
import { SettingsModule } from '../modules/settings';

/** Root module of the worker process. The only place that loads job submodules. */
@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    QueueModule,
    AuditModule,
    SettingsModule,
    NotificationsModule,
    NotificationsJobsModule,
    OrdersJobsModule,
    RefundsJobsModule,
  ],
})
export class WorkerModule {}
