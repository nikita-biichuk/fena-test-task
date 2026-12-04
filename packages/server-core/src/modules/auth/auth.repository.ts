import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { SESSION_TTL_DAYS } from '@fena-test-task/shared';
import { DatabaseService } from '../database';
import { loginTokens, sessions, type LoginTokenRow, type SessionRow } from './auth.schema';

/** A session is only written again when it was last used longer ago than this (a sliding window with few writes). */
const TOUCH_AFTER_SECONDS = 60;

/** Queries of login tokens and sessions. Uses the current transaction when there is one. */
@Injectable()
export class AuthRepository {
  constructor(private readonly database: DatabaseService) {}

  async insertLoginToken(values: typeof loginTokens.$inferInsert): Promise<void> {
    await this.database.db.insert(loginTokens).values(values);
  }

  /**
   * Single use, atomic: marks the token consumed only if it is of this kind, not used and not
   * expired. Two requests with the same token race on this one UPDATE and exactly one wins.
   */
  async consumeLoginToken(tokenHash: string, kind: string): Promise<LoginTokenRow | undefined> {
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

  async findLoginToken(tokenHash: string): Promise<LoginTokenRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(loginTokens)
      .where(eq(loginTokens.tokenHash, tokenHash));
    return row;
  }

  async insertSession(values: typeof sessions.$inferInsert): Promise<SessionRow> {
    const [row] = await this.database.db.insert(sessions).values(values).returning();
    return row as SessionRow;
  }

  /** A session that is neither revoked nor expired. */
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

  /** Slides the session's expiry forward, at most once a minute. Returns true when it wrote. */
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

  /** Ends the session at once. Returns the session if it was active. */
  async revokeSession(sessionHash: string): Promise<SessionRow | undefined> {
    const [row] = await this.database.db
      .update(sessions)
      .set({ revokedAt: sql`now()` })
      .where(and(eq(sessions.sessionHash, sessionHash), isNull(sessions.revokedAt)))
      .returning();
    return row;
  }
}
