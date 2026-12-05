import { Module } from '@nestjs/common';
import { RefundsCoreModule } from '../processing/refunds-core.module';
import { RefundSweeperProcessor } from './refund-sweeper.processor';
import { RefundProcessor } from './refund.processor';

/** Worker only: the refund job and the sweeper that backs it up. */
@Module({
  imports: [RefundsCoreModule],
  providers: [RefundProcessor, RefundSweeperProcessor],
})
export class RefundsJobsModule {}
