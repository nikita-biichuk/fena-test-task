import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { MigrationStatusService } from './migration-status.service';
import { TransactionRunner } from './transaction/transaction-runner';

@Global()
@Module({
  providers: [DatabaseService, TransactionRunner, MigrationStatusService],
  exports: [DatabaseService, TransactionRunner, MigrationStatusService],
})
export class DatabaseModule {}
