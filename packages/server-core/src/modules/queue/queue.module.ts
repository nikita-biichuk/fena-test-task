import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { DEFAULT_SCHEDULE_REFRESH_MS, QUEUE_SCHEDULE_REFRESH_MS } from './queue.constants';
import { QueuesService } from './queues.service';
import { WorkerRunner } from './worker-runner.service';

/** BullMQ wiring: producers for every queue and the runner that starts workers in the worker process. */
@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [
    QueuesService,
    WorkerRunner,
    { provide: QUEUE_SCHEDULE_REFRESH_MS, useValue: DEFAULT_SCHEDULE_REFRESH_MS },
  ],
  exports: [QueuesService, WorkerRunner],
})
export class QueueModule {}
