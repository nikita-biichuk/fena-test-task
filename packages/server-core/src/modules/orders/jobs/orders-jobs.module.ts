import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../../infrastructure/idempotency';
import { OrderLifecycleModule } from '../lifecycle/order-lifecycle.module';
import { ExpirySweeperProcessor } from './expiry-sweeper.processor';
import { OrderExpiryProcessor } from './order-expiry.processor';

@Module({
  imports: [OrderLifecycleModule, IdempotencyModule],
  providers: [OrderExpiryProcessor, ExpirySweeperProcessor],
})
export class OrdersJobsModule {}
