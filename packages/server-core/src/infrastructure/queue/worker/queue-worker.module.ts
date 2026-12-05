import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { DEFAULT_SCHEDULE_REFRESH_MS, QUEUE_SCHEDULE_REFRESH_MS } from '../queue.constants';
import { WorkerRunner } from './worker-runner.service';

/** The runner that starts a BullMQ worker per enabled queue. Worker process only: it needs `WorkerConfig`. */
@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [
    WorkerRunner,
    { provide: QUEUE_SCHEDULE_REFRESH_MS, useValue: DEFAULT_SCHEDULE_REFRESH_MS },
  ],
  exports: [WorkerRunner],
})
export class QueueWorkerModule {}
