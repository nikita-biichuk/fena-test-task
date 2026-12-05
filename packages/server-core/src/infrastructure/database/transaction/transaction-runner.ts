import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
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
   * Runs `callback` once the outermost transaction has committed, or right away when there is
   * none. It never runs when the transaction rolls back. For in memory state such as caches.
   */
  afterCommit(callback: () => void): void {
    const store = transactionStorage.getStore();
    if (store) store.afterCommit.push(callback);
    else callback();
  }
}
