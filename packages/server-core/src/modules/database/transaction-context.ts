import { AsyncLocalStorage } from 'node:async_hooks';
import type { Database } from './database.types';

/** Holds the open transaction of the current async flow, if any. */
export const transactionStorage = new AsyncLocalStorage<{ tx: Database }>();
