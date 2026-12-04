import { Module } from '@nestjs/common';
import { AdminModule } from '../modules/admin';
import { AdminsModule } from '../modules/admins';
import { AuditModule } from '../modules/audit';
import { AuthModule } from '../modules/auth';
import { CatalogHttpModule, CatalogModule } from '../modules/catalog';
import { ConfigModule } from '../modules/config';
import { CouponsModule } from '../modules/coupons';
import { CustomersModule } from '../modules/customers';
import { DatabaseModule } from '../modules/database';
import { ErrorsModule } from '../modules/errors';
import { HealthModule } from '../modules/health';
import { LoggingModule } from '../modules/logging';
import { IdempotencyModule } from '../modules/idempotency';
import { NotificationsModule } from '../modules/notifications';
import { OrdersModule } from '../modules/orders';
import { PaymentsModule } from '../modules/payments';
import { QueueModule } from '../modules/queue';
import { RedisModule } from '../modules/redis';
import { RefundsModule } from '../modules/refunds';
import { SecurityModule } from '../modules/security';
import { SettingsModule } from '../modules/settings';

/** Root module of the HTTP process. Loads HTTP modules only, never a `jobs/` submodule. */
@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    RedisModule,
    QueueModule,
    ErrorsModule,
    SecurityModule,
    HealthModule,
    AuditModule,
    SettingsModule,
    NotificationsModule,
    CustomersModule,
    AdminsModule,
    AuthModule,
    CatalogModule,
    CatalogHttpModule,
    CouponsModule,
    IdempotencyModule,
    OrdersModule,
    PaymentsModule,
    RefundsModule,
    AdminModule,
  ],
})
export class ApiModule {}
