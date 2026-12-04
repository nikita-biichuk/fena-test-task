import { Injectable } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { transactionStorage } from './transaction-context';

/**
 * Runs a function in one database transaction that spans every module it calls. Repositories
 * pick the transaction up through `DatabaseService.db`, so services never pass a `tx` around.
 * Calling `run` inside another `run` joins the outer transaction.
 */
@Injectable()
export class TransactionRunner {
  constructor(private readonly database: DatabaseService) {}

  /** Commits when `fn` resolves and rolls everything back when it throws. */
  run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.database.inTransaction) return fn();
    return this.database.root.transaction((tx) => transactionStorage.run({ tx }, fn));
  }
}
