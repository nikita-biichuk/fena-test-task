import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../../infrastructure/idempotency';
import { OrderLifecycleModule } from '../lifecycle/order-lifecycle.module';
import { ExpirySweeperProcessor } from './expiry-sweeper.processor';
import { OrderExpiryProcessor } from './order-expiry.processor';

/** Worker only: the delayed order expiry job and the sweeper that backs it up. */
@Module({
  imports: [OrderLifecycleModule, IdempotencyModule],
  providers: [OrderExpiryProcessor, ExpirySweeperProcessor],
})
export class OrdersJobsModule {}
