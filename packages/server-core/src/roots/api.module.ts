import { Module } from '@nestjs/common';
import { AccountModule } from '../modules/account';
import { AdminModule } from '../modules/admin';
import { AdminAccountsModule } from '../modules/admin-accounts';
import { AuditModule } from '../modules/audit';
import { AuthModule } from '../modules/auth';
import { CatalogHttpModule, CatalogModule } from '../modules/catalog';
import { ConfigModule } from '../infrastructure/config';
import { CouponsModule } from '../modules/coupons';
import { CustomersModule } from '../modules/customers';
import { DatabaseModule } from '../infrastructure/database';
import { ErrorsModule } from '../infrastructure/errors';
import { HealthModule } from '../infrastructure/health';
import { LoggingModule } from '../infrastructure/logging';
import { IdempotencyModule } from '../infrastructure/idempotency';
import { NotificationsModule } from '../modules/notifications';
import { OrdersModule } from '../modules/orders';
import { PaymentsModule } from '../modules/payments';
import { QueueModule } from '../infrastructure/queue';
import { RedisModule } from '../infrastructure/redis';
import { RefundsModule } from '../modules/refunds';
import { SecurityModule } from '../infrastructure/security';
import { SettingsHttpModule, SettingsModule } from '../modules/settings';
import { TicketsModule } from '../modules/tickets';

/** Loads HTTP modules only, never a `jobs/` submodule. */
@Module({
  imports: [
    ConfigModule.forApi(),
    LoggingModule,
    DatabaseModule,
    RedisModule,
    QueueModule,
    ErrorsModule,
    SecurityModule,
    HealthModule,
    AuditModule,
    SettingsModule,
    SettingsHttpModule,
    NotificationsModule,
    CustomersModule,
    AdminAccountsModule,
    AuthModule,
    CatalogModule,
    CatalogHttpModule,
    CouponsModule,
    IdempotencyModule,
    OrdersModule,
    PaymentsModule,
    RefundsModule,
    TicketsModule,
    AccountModule,
    AdminModule,
  ],
})
export class ApiModule {}
