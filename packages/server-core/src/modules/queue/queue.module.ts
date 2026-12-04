import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { QueuesService } from './queues.service';
import { WorkerRunner } from './worker-runner.service';

/** BullMQ wiring: producers for every queue and the runner that starts workers in the worker process. */
@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [QueuesService, WorkerRunner],
  exports: [QueuesService, WorkerRunner],
})
export class QueueModule {}
