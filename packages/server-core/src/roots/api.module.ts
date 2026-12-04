import { Module } from '@nestjs/common';
import { AuditModule } from '../modules/audit';
import { CatalogModule } from '../modules/catalog';
import { ConfigModule } from '../modules/config';
import { CustomersModule } from '../modules/customers';
import { DatabaseModule } from '../modules/database';
import { ErrorsModule } from '../modules/errors';
import { HealthModule } from '../modules/health';
import { LoggingModule } from '../modules/logging';
import { NotificationsModule } from '../modules/notifications';
import { RedisModule } from '../modules/redis';
import { SecurityModule } from '../modules/security';
import { SettingsModule } from '../modules/settings';

/** Root module of the HTTP process. Loads HTTP modules only, never a `jobs/` submodule. */
@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    RedisModule,
    ErrorsModule,
    SecurityModule,
    HealthModule,
    AuditModule,
    SettingsModule,
    NotificationsModule,
    CustomersModule,
    CatalogModule,
  ],
})
export class ApiModule {}
