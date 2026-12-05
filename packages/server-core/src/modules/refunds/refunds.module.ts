import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule } from '../orders';
import { SettingsModule } from '../settings';
import { RefundsCoreModule } from './processing/refunds-core.module';
import { CustomerRefundsController, OrderRefundController } from './refunds.controller';
import { RefundsService } from './refunds.service';

/** Full refunds: the customer's request and the worker queueing. The admin's queue is in `admin/refunds`. */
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
  controllers: [OrderRefundController, CustomerRefundsController],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
