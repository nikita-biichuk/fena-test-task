import { Module } from '@nestjs/common';
import { AdminsRepository } from './admins.repository';
import { AdminsService } from './admins.service';

/** Admins of the shop. No HTTP surface: auth reads them through the service. */
@Module({
  providers: [AdminsRepository, AdminsService],
  exports: [AdminsService],
})
export class AdminsModule {}
