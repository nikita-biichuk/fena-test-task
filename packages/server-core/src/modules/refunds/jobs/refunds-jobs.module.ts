import { Module } from '@nestjs/common';
import { RefundsCoreModule } from '../processing/refunds-core.module';
import { RefundSweeperProcessor } from './refund-sweeper.processor';
import { RefundProcessor } from './refund.processor';

@Module({
  imports: [RefundsCoreModule],
  providers: [RefundProcessor, RefundSweeperProcessor],
})
export class RefundsJobsModule {}
