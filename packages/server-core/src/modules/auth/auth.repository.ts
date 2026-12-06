import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { LOGIN_LINK_TTL_MINUTES, SESSION_TTL_DAYS, type AuthKind } from '@fena-test-task/shared';
import { DatabaseService, deleteBatchWhere, olderThanDays } from '../../infrastructure/database';
import { loginTokens, sessions, type LoginTokenRow, type SessionRow } from './auth.schema';
import type { RefusedLoginToken } from './domain/secrets';

// A session is written again only if last used longer ago than this (few writes, still sliding).
const TOUCH_AFTER_SECONDS = 60;

@Injectable()
export class AuthRepository {
  constructor(private readonly database: DatabaseService) {}

  /** Expiry is set here from the database clock, the same one every expiry check reads. */
  async insertLoginToken(
    values: Omit<typeof loginTokens.$inferInsert, 'expiresAt'>,
  ): Promise<void> {
    await this.database.db.insert(loginTokens).values({
      ...values,
      expiresAt: sql`now() + make_interval(mins => ${LOGIN_LINK_TTL_MINUTES})`,
    });
  }

  // Single use: one UPDATE marks it consumed only if of this kind,
  // unused and unexpired, so racing requests have one winner.
  async consumeLoginToken(tokenHash: string, kind: AuthKind): Promise<LoginTokenRow | undefined> {
    const [row] = await this.database.db
      .update(loginTokens)
      .set({ consumedAt: sql`now()` })
      .where(
        and(
          eq(loginTokens.tokenHash, tokenHash),
          eq(loginTokens.kind, kind),
          isNull(loginTokens.consumedAt),
          gt(loginTokens.expiresAt, sql`now()`),
        ),
      )
      .returning();
    return row;
  }

  async findLoginToken(tokenHash: string): Promise<RefusedLoginToken | undefined> {
    const [row] = await this.database.db
      .select({
        kind: loginTokens.kind,
        consumedAt: loginTokens.consumedAt,
        expired: sql<boolean>`${loginTokens.expiresAt} <= now()`,
      })
      .from(loginTokens)
      .where(eq(loginTokens.tokenHash, tokenHash));
    return row;
  }

  /** Expiry is set here from the database clock, the same one every expiry check reads. */
  async insertSession(
    values: Omit<typeof sessions.$inferInsert, 'expiresAt'>,
  ): Promise<SessionRow> {
    const [row] = await this.database.db
      .insert(sessions)
      .values({ ...values, expiresAt: sql`now() + make_interval(days => ${SESSION_TTL_DAYS})` })
      .returning();
    return row as SessionRow;
  }

  async findActiveSession(sessionHash: string): Promise<SessionRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.sessionHash, sessionHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, sql`now()`),
        ),
      );
    return row;
  }

  /** At most once a minute. Returns true when it wrote. */
  async touchSession(id: string): Promise<boolean> {
    const rows = await this.database.db
      .update(sessions)
      .set({
        lastUsedAt: sql`now()`,
        expiresAt: sql`now() + make_interval(days => ${SESSION_TTL_DAYS})`,
      })
      .where(
        and(
          eq(sessions.id, id),
          isNull(sessions.revokedAt),
          lt(sessions.lastUsedAt, sql`now() - make_interval(secs => ${TOUCH_AFTER_SECONDS})`),
        ),
      )
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async revokeSession(sessionHash: string): Promise<SessionRow | undefined> {
    const [row] = await this.database.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.sessionHash, sessionHash), isNull(sessions.revokedAt)))
      .returning();
    return row;
  }

  /** Ends every live session of one person, by the same guarded update a logout uses. */
  async revokeAllSessions(kind: AuthKind, subjectId: string): Promise<number> {
    const rows = await this.database.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(
        and(eq(sessions.kind, kind), eq(sessions.subjectId, subjectId), isNull(sessions.revokedAt)),
      )
      .returning({ id: sessions.id });
    return rows.length;
  }

  /** Sessions that expired or were revoked more than `days` ago; a live session matches neither. */
  purgeSessionsBatch(days: number, limit: number): Promise<number> {
    return deleteBatchWhere(
      this.database.db,
      sessions,
      sql`${olderThanDays(sessions.expiresAt, days)} or ${olderThanDays(sessions.revokedAt, days)}`,
      limit,
    );
  }

  /** Tokens used or expired more than `days` ago; an unused token inside its lifetime matches neither. */
  purgeLoginTokensBatch(days: number, limit: number): Promise<number> {
    return deleteBatchWhere(
      this.database.db,
      loginTokens,
      sql`${olderThanDays(loginTokens.expiresAt, days)} or ${olderThanDays(loginTokens.consumedAt, days)}`,
      limit,
    );
  }
}
