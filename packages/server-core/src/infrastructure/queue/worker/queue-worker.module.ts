import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { DEFAULT_SCHEDULE_REFRESH_MS, QUEUE_SCHEDULE_REFRESH_MS } from '../queue.constants';
import { WorkerHeartbeat } from './worker-heartbeat';
import { WorkerRunner } from './worker-runner.service';

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [
    WorkerRunner,
    WorkerHeartbeat,
    { provide: QUEUE_SCHEDULE_REFRESH_MS, useValue: DEFAULT_SCHEDULE_REFRESH_MS },
  ],
  exports: [WorkerRunner],
})
export class QueueWorkerModule {}
