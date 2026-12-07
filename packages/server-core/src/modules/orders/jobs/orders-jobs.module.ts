import { Module } from '@nestjs/common';
import { OrderLifecycleModule } from '../lifecycle/order-lifecycle.module';
import { ExpirySweeperProcessor } from './expiry-sweeper.processor';
import { OrderExpiryProcessor } from './order-expiry.processor';

@Module({
  imports: [OrderLifecycleModule],
  providers: [OrderExpiryProcessor, ExpirySweeperProcessor],
})
export class OrdersJobsModule {}
