import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule } from '../orders';
import { SettingsModule } from '../settings';
import { CustomerRefundsService } from './account/customer-refunds.service';
import { RefundsCoreModule } from './processing/refunds-core.module';
import { CustomerRefundsController, OrderRefundController } from './refunds.controller';
import { RefundDecisionsService } from './refund-decisions.service';
import { RefundOpeningService } from './refund-opening.service';
import { RefundsService } from './refunds.service';

/** The admin's queue is in `admin/refunds`. */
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
  providers: [RefundsService, RefundDecisionsService, RefundOpeningService, CustomerRefundsService],
  exports: [RefundsService, RefundDecisionsService, CustomerRefundsService],
})
export class RefundsModule {}
