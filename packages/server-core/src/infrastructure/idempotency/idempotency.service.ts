import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { IDEMPOTENCY_KEY_PATTERN } from '@fena-test-task/shared';
import { DatabaseService, purgeInBatches, TransactionRunner, type PurgeLimits } from '../database';
import { requestHash } from './domain/request-hash';
import {
  IdempotencyKeyInvalidError,
  IdempotencyKeyRequiredError,
  IdempotencyKeyReusedError,
  RequestInProgressError,
} from './idempotency.errors';
import { IdempotencyRepository, type KeyScope } from './idempotency.repository';

const IDEMPOTENCY_TTL_HOURS = 24;

// A dead request leaves its claim behind, so the key runs again after the lease;
// far longer than any pay call (the pool cancels a statement after 30 seconds).
const IDEMPOTENCY_LEASE_SECONDS = 60;

interface IdempotentRequest extends KeyScope {
  body: unknown;
}

interface IdempotentResponse<T> {
  status: number;
  body: T;
}

export interface IdempotentResult<T> extends IdempotentResponse<T> {
  replayed: boolean;
}

export const IDEMPOTENT_REPLAYED_HEADER = 'Idempotent-Replayed';

export interface ReplayResponse {
  setHeader(name: string, value: string): unknown;
}

/** Runs a request once per idempotency key, stored in Postgres. */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(
    private readonly repository: IdempotencyRepository,
    private readonly transactions: TransactionRunner,
    private readonly database: DatabaseService,
  ) {}

  parseKey(header: string | string[] | undefined): string {
    const value = Array.isArray(header) ? header[0] : header;
    if (value === undefined || value.trim() === '') throw new IdempotencyKeyRequiredError();
    const key = value.trim();
    if (!IDEMPOTENCY_KEY_PATTERN.test(key)) throw new IdempotencyKeyInvalidError();
    return key;
  }

  /** Runs `work` once per key: a replay returns the stored response, a clash is 422 or 409. */
  async execute<T>(
    request: IdempotentRequest,
    work: () => Promise<IdempotentResponse<T>>,
  ): Promise<IdempotentResult<T>> {
    if (this.database.inTransaction) {
      throw new Error('An idempotent request must start outside a transaction.');
    }
    const scope: KeyScope = {
      endpoint: request.endpoint,
      resourceId: request.resourceId,
      key: request.key,
    };
    const hash = requestHash(request.body);
    const leaseToken = randomUUID();

    const claimed = await this.claimOrDecide(scope, hash, leaseToken);
    // The stored body is what the first request returned, so it has the shape `work` produced.
    if ('replay' in claimed)
      return { ...(claimed.replay as IdempotentResponse<T>), replayed: true };

    try {
      const response = await this.transactions.run(async () => {
        const result = await work();
        const stored = await this.repository.complete(claimed.id, leaseToken, result);
        // The lease was taken over by a later request (this one ran past its lease): undo the work.
        if (!stored) throw new RequestInProgressError();
        return result;
      });
      return { ...response, replayed: false };
    } catch (error) {
      await this.repository.release(claimed.id, leaseToken).catch((releaseError: unknown) => {
        // The lease still ends on its own, so the key is not stuck forever.
        this.logger.warn(`Could not release an idempotency claim: ${String(releaseError)}`);
      });
      throw error;
    }
  }

  /**
   * Forgets the stored answers about these resources (a customer or their orders), so a replay
   * after an anonymisation runs again instead of returning a body that holds the old email. IDs
   * are UUIDs, so no endpoint needs naming; the table holds one day of keys at most.
   */
  discardCompleted(resourceIds: readonly string[]): Promise<number> {
    return this.repository.deleteCompletedFor(resourceIds);
  }

  /** Deletes keys past their 24 hours in small batches and returns how many went. */
  purgeExpired(limits: PurgeLimits): Promise<number> {
    return purgeInBatches((batchSize) => this.repository.purgeExpiredBatch(batchSize), limits);
  }

  private async claimOrDecide(
    scope: KeyScope,
    hash: string,
    leaseToken: string,
  ): Promise<{ id: string } | { replay: IdempotentResponse<unknown> }> {
    // A few passes cover a row that is deleted between the claim and the read.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const claimed = await this.repository.claim(scope, {
        requestHash: hash,
        leaseToken,
        leaseSeconds: IDEMPOTENCY_LEASE_SECONDS,
        ttlHours: IDEMPOTENCY_TTL_HOURS,
      });
      if (claimed) return { id: claimed.id };

      const existing = await this.repository.find(scope);
      if (!existing) continue;
      if (existing.requestHash !== hash) throw new IdempotencyKeyReusedError();
      if (
        existing.status === 'completed' &&
        existing.responseStatus !== null &&
        existing.responseBody !== null
      ) {
        return { replay: { status: existing.responseStatus, body: existing.responseBody } };
      }
      throw new RequestInProgressError();
    }
    throw new RequestInProgressError();
  }
}
