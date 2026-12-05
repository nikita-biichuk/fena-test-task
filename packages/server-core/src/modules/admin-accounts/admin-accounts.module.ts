import { Module } from '@nestjs/common';
import { AdminAccountsRepository } from './admin-accounts.repository';
import { AdminAccountsService } from './admin-accounts.service';

@Module({
  providers: [AdminAccountsRepository, AdminAccountsService],
  exports: [AdminAccountsService],
})
export class AdminAccountsModule {}
