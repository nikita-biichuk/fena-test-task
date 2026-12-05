import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { transactionStorage } from './transaction-context';

/**
 * Repositories pick the transaction up through `DatabaseService.db`, so services never pass a `tx`
 * around. A nested `run` joins the outer transaction.
 */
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

  /**
   * Runs once the outermost transaction committed (right away when there is none), never on a
   * rollback. For in memory state such as caches.
   */
  afterCommit(callback: () => void): void {
    const store = transactionStorage.getStore();
    if (store) store.afterCommit.push(callback);
    else callback();
  }
}
