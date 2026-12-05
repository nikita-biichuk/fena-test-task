import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { TransactionRunner } from './transaction/transaction-runner';

@Global()
@Module({
  providers: [DatabaseService, TransactionRunner],
  exports: [DatabaseService, TransactionRunner],
})
export class DatabaseModule {}
