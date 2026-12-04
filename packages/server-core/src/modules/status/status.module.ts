import { Module } from '@nestjs/common';
import { StatusController } from './status.controller';
import { StatusService } from './status.service';

/** Placeholder module that shows the module layout: one controller, one service. */
@Module({
  controllers: [StatusController],
  providers: [StatusService],
})
export class StatusModule {}
