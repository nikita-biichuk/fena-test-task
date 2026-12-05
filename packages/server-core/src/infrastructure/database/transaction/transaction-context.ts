import { AsyncLocalStorage } from 'node:async_hooks';
import type { Database } from '../database.types';

interface TransactionStore {
  tx: Database;
  afterCommit: (() => void)[];
}

export const transactionStorage = new AsyncLocalStorage<TransactionStore>();
