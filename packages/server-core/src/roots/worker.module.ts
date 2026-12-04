import { Module } from '@nestjs/common';
import { AuditModule } from '../modules/audit';
import { ConfigModule } from '../modules/config';
import { DatabaseModule } from '../modules/database';
import { LoggingModule } from '../modules/logging';
import { NotificationsJobsModule, NotificationsModule } from '../modules/notifications';
import { QueueModule } from '../modules/queue';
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
  ],
})
export class WorkerModule {}
