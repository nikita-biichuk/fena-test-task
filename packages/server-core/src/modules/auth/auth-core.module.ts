import { Module } from '@nestjs/common';
import { AuthMaintenanceService } from './auth-maintenance.service';
import { AuthRepository } from './auth.repository';

/** The auth data access, with no HTTP, guards or Redis, so the worker can load it. */
@Module({
  providers: [AuthRepository, AuthMaintenanceService],
  exports: [AuthRepository, AuthMaintenanceService],
})
export class AuthCoreModule {}
