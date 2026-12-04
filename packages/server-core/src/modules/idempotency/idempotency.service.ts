import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { IDEMPOTENCY_KEY_PATTERN } from '@fena-test-task/shared';
import { DatabaseService, TransactionRunner } from '../database';
import { requestHash } from './domain/request-hash';
import {
  IdempotencyKeyInvalidError,
  IdempotencyKeyRequiredError,
  IdempotencyKeyReusedError,
  RequestInProgressError,
} from './idempotency.errors';
import { IdempotencyRepository, type KeyScope } from './idempotency.repository';

/** How long a stored key and its response count: 24 hours. */
export const IDEMPOTENCY_TTL_HOURS = 24;

/**
 * How long a claim blocks duplicates while its request runs. A request that dies (a crash, a
 * restart) leaves its claim behind, and the same key runs again once this lease is over. Far
 * longer than any pay call (the pool cancels a statement after 30 seconds).
 */
export const IDEMPOTENCY_LEASE_SECONDS = 60;

/** What one use of a key is about: the endpoint, the record it acts on, the key and the body. */
export interface IdempotentRequest extends KeyScope {
  /** The validated request body. The same key with another body is refused. */
  body: unknown;
}

/** The response of the work, which is what a repeat of the same key gets back. */
export interface IdempotentResponse<T> {
  status: number;
  body: T;
}

/** The answer of `execute`: the response, and whether it is a stored one from an earlier request. */
export interface IdempotentResult<T> extends IdempotentResponse<T> {
  replayed: boolean;
}

/** The response header that marks an answer stored by an earlier request with the same key. */
export const IDEMPOTENT_REPLAYED_HEADER = 'Idempotent-Replayed';

/** The one member of the Express response a controller needs to mark a replayed answer. */
export interface ReplayResponse {
  setHeader(name: string, value: string): unknown;
}

/**
 * Makes an endpoint safe to retry. The key is claimed (and committed) before any work starts, so
 * a duplicate that arrives while the first is running gets 409. The work runs in one transaction
 * together with the write that stores its response, so a stored response always describes a
 * committed change. Keys live in Postgres, so they survive restarts and work across instances.
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(
    private readonly repository: IdempotencyRepository,
    private readonly transactions: TransactionRunner,
    private readonly database: DatabaseService,
  ) {}

  /** Reads the `Idempotency-Key` header value: required, and 8 to 128 safe characters. */
  parseKey(header: string | string[] | undefined): string {
    const value = Array.isArray(header) ? header[0] : header;
    if (value === undefined || value.trim() === '') throw new IdempotencyKeyRequiredError();
    const key = value.trim();
    if (!IDEMPOTENCY_KEY_PATTERN.test(key)) throw new IdempotencyKeyInvalidError();
    return key;
  }

  /**
   * Runs `work` once for this key. Same key and body again: the stored response (`replayed`).
   * Same key, another body: 422. Same key while the first run is in flight: 409. A key whose first
   * run never finished (crash) or failed runs again (with the same body, once its lease is over).
   * Call it outside any transaction (it throws inside one): the claim must commit before `work`
   * starts, `work` gets its own transaction, and a thrown error rolls it back and frees the key.
   */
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

  /** Deletes keys past their 24 hours. Run by the sweeper. */
  purgeExpired(): Promise<number> {
    return this.repository.purgeExpired();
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
