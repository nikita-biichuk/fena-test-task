import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit';
import { CustomersModule } from '../../customers';
import { NotificationsModule } from '../../notifications';
import { OrderLifecycleModule } from '../../orders';
import { PaymentProviderModule } from '../../payments';
import { RefundJobScheduler } from './refund-job.scheduler';
import { RefundProcessingService } from './refund-processing.service';
import { RefundsRepository } from '../refunds.repository';

/** No HTTP, Redis client or auth, so both the api and the worker load it. */
@Module({
  imports: [
    AuditModule,
    CustomersModule,
    NotificationsModule,
    OrderLifecycleModule,
    PaymentProviderModule,
  ],
  providers: [RefundsRepository, RefundJobScheduler, RefundProcessingService],
  exports: [RefundsRepository, RefundJobScheduler, RefundProcessingService],
})
export class RefundsCoreModule {}
