import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

/** Liveness and readiness endpoints under `/api/health`. */
@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
