import { Module } from '@nestjs/common';
import { AdminAccountsRepository } from './admin-accounts.repository';
import { AdminAccountsService } from './admin-accounts.service';

/** Admin accounts of the shop. No HTTP surface: auth reads them through the service. */
@Module({
  providers: [AdminAccountsRepository, AdminAccountsService],
  exports: [AdminAccountsService],
})
export class AdminAccountsModule {}
