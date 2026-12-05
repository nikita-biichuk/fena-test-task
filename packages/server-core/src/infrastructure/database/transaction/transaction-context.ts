import { AsyncLocalStorage } from 'node:async_hooks';
import type { Database } from '../database.types';

/** The open transaction of the current async flow, with the callbacks to run once it commits. */
export interface TransactionStore {
  tx: Database;
  afterCommit: (() => void)[];
}

/** Holds the open transaction of the current async flow, if any. */
export const transactionStorage = new AsyncLocalStorage<TransactionStore>();
