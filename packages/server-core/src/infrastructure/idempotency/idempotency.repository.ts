import { Injectable } from '@nestjs/common';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { DatabaseService, deleteBatchWhere } from '../database';
import { idempotencyKeys, type IdempotencyKeyRow } from './idempotency.schema';

export interface KeyScope {
  endpoint: string;
  resourceId: string;
  key: string;
}

/** Every state change is one guarded statement. */
@Injectable()
export class IdempotencyRepository {
  constructor(private readonly database: DatabaseService) {}

  async claim(
    scope: KeyScope,
    values: { requestHash: string; leaseToken: string; leaseSeconds: number; ttlHours: number },
  ): Promise<IdempotencyKeyRow | undefined> {
    const lockedUntil = sql`now() + make_interval(secs => ${values.leaseSeconds})`;
    const expiresAt = sql`now() + make_interval(hours => ${values.ttlHours})`;
    const [row] = await this.database.db
      .insert(idempotencyKeys)
      .values({
        ...scope,
        requestHash: values.requestHash,
        status: 'in_progress',
        leaseToken: values.leaseToken,
        lockedUntil,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: [idempotencyKeys.endpoint, idempotencyKeys.resourceId, idempotencyKeys.key],
        set: {
          requestHash: values.requestHash,
          status: 'in_progress',
          leaseToken: values.leaseToken,
          lockedUntil,
          expiresAt,
          responseStatus: null,
          responseBody: null,
          createdAt: sql`now()`,
        },
        setWhere: sql`${idempotencyKeys.expiresAt} <= now() or (${idempotencyKeys.status} = 'in_progress' and ${idempotencyKeys.lockedUntil} <= now() and ${idempotencyKeys.requestHash} = ${values.requestHash})`,
      })
      .returning();
    return row;
  }

  async find(scope: KeyScope): Promise<IdempotencyKeyRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.endpoint, scope.endpoint),
          eq(idempotencyKeys.resourceId, scope.resourceId),
          eq(idempotencyKeys.key, scope.key),
        ),
      );
    return row;
  }

  async complete(
    id: string,
    leaseToken: string,
    response: { status: number; body: unknown },
  ): Promise<boolean> {
    const rows = await this.database.db
      .update(idempotencyKeys)
      .set({
        status: 'completed',
        responseStatus: response.status,
        responseBody: response.body,
        lockedUntil: null,
      })
      .where(
        and(
          eq(idempotencyKeys.id, id),
          eq(idempotencyKeys.leaseToken, leaseToken),
          eq(idempotencyKeys.status, 'in_progress'),
        ),
      )
      .returning({ id: idempotencyKeys.id });
    return rows.length > 0;
  }

  async release(id: string, leaseToken: string): Promise<void> {
    await this.database.db
      .delete(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.id, id),
          eq(idempotencyKeys.leaseToken, leaseToken),
          eq(idempotencyKeys.status, 'in_progress'),
        ),
      );
  }

  /** Only finished answers: a claim in progress still belongs to a running request. */
  async deleteCompletedFor(resourceIds: readonly string[]): Promise<number> {
    if (resourceIds.length === 0) return 0;
    const rows = await this.database.db
      .delete(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.status, 'completed'),
          inArray(idempotencyKeys.resourceId, [...resourceIds]),
        ),
      )
      .returning({ id: idempotencyKeys.id });
    return rows.length;
  }

  /** Deletes one batch of expired keys; expiry is checked on the database clock like every claim. */
  purgeExpiredBatch(limit: number): Promise<number> {
    return deleteBatchWhere(
      this.database.db,
      idempotencyKeys,
      lte(idempotencyKeys.expiresAt, sql`now()`),
      limit,
    );
  }
}
