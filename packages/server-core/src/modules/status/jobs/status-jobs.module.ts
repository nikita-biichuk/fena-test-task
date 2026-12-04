import { Module } from '@nestjs/common';
import { WorkerKeepAliveService } from './worker-keep-alive.service';

@Module({ providers: [WorkerKeepAliveService] })
export class StatusJobsModule {}
