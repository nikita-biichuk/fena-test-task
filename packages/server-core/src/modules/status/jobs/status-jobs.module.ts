import { Module } from '@nestjs/common';
import { WorkerKeepAliveService } from './worker-keep-alive.service';

/** Worker-only submodule of status: a keep-alive provider, no HTTP surface. */
@Module({ providers: [WorkerKeepAliveService] })
export class StatusJobsModule {}
