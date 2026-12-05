import { Injectable } from '@nestjs/common';
import { and, eq, lte, sql } from 'drizzle-orm';
import { DatabaseService } from '../database';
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

  /**
   * Claims the key in one statement. A new key is inserted. An existing one is taken over only
   * when it is past its 24 hours (any body may use it then), or when its first request never
   * finished, its lease ran out and the body is the same one. A lapsed claim with another body is
   * not taken over, so the caller answers 422 as it does while the first request is alive.
   * Returns the claimed row, or nothing when someone else holds or has completed the key.
   */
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

  async purgeExpired(): Promise<number> {
    const rows = await this.database.db
      .delete(idempotencyKeys)
      .where(lte(idempotencyKeys.expiresAt, sql`now()`))
      .returning({ id: idempotencyKeys.id });
    return rows.length;
  }
}
