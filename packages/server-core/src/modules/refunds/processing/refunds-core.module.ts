import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit';
import { CustomersModule } from '../../customers';
import { NotificationsModule } from '../../notifications';
import { OrderLifecycleModule } from '../../orders';
import { PaymentProviderModule } from '../../payments';
import { RefundJobScheduler } from './refund-job.scheduler';
import { RefundProcessingService } from './refund-processing.service';
import { RefundsRepository } from '../refunds.repository';

/**
 * The refund state changes without any HTTP, Redis client or auth: the repository, the job
 * scheduler and the processing service. Both the api (the admin's click queues the job) and the
 * worker (the job runs it) load it.
 */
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
