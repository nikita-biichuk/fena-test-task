import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../idempotency';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule } from '../orders';
import { SettingsModule } from '../settings';
import { RefundsCoreModule } from './refunds-core.module';
import {
  AdminRefundsController,
  CustomerRefundsController,
  OrderRefundController,
} from './refunds.controller';
import { RefundsService } from './refunds.service';

/** Full refunds: the customer's request, the admin's queue and decisions, and the worker queueing. */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CustomersModule,
    IdempotencyModule,
    NotificationsModule,
    OrderLifecycleModule,
    RefundsCoreModule,
    SettingsModule,
  ],
  controllers: [OrderRefundController, CustomerRefundsController, AdminRefundsController],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
