import { Global, Module } from '@nestjs/common';
import { QueuesService } from './queues.service';

/** BullMQ producers for every queue. Loaded by the api and the worker. */
@Global()
@Module({
  providers: [QueuesService],
  exports: [QueuesService],
})
export class QueueModule {}
