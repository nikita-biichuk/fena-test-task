import { Module } from '@nestjs/common';
import { StatusJobsModule } from '../modules/status';

/** Root module of the worker process. The only place that loads job submodules. */
@Module({ imports: [StatusJobsModule] })
export class WorkerModule {}
