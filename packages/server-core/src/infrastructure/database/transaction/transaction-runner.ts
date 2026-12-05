import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { transactionStorage } from './transaction-context';

/** Runs work in one transaction that repositories join through `DatabaseService.db`. */
@Injectable()
export class TransactionRunner {
  constructor(private readonly database: DatabaseService) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.database.inTransaction) return fn();
    const afterCommit: (() => void)[] = [];
    const result = await this.database.root.transaction((tx) =>
      transactionStorage.run({ tx, afterCommit }, fn),
    );
    for (const callback of afterCommit) callback();
    return result;
  }

  /** Runs once the outermost transaction committed (at once if none), never on rollback. */
  afterCommit(callback: () => void): void {
    const store = transactionStorage.getStore();
    if (store) store.afterCommit.push(callback);
    else callback();
  }
}
