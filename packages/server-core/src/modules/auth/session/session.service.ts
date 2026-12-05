import { Injectable } from '@nestjs/common';
import type { AuthKind } from '@fena-test-task/shared';
import { AuthRepository } from '../auth.repository';
import { generateSecret, hashSecret } from '../domain/secrets';

/** Who a session belongs to: a customer or an admin, by ID. */
export interface Principal {
  kind: AuthKind;
  id: string;
}

/** A session that was just opened. `id` is the raw value for the cookie, never stored. */
export interface OpenedSession {
  id: string;
  expiresAt: Date;
}

/** An active session found for a cookie. `refreshed` is true when its expiry slid forward just now. */
export interface ActiveSession {
  principal: Principal;
  refreshed: boolean;
}

/** Server side sessions in Postgres. Redis is never the source of truth. */
@Injectable()
export class SessionService {
  constructor(private readonly repository: AuthRepository) {}

  /** Opens a session for a customer or admin. Call inside the transaction that consumed the login token. */
  async open(principal: Principal): Promise<OpenedSession> {
    const id = generateSecret();
    const row = await this.repository.insertSession({
      sessionHash: hashSecret(id),
      kind: principal.kind,
      subjectId: principal.id,
    });
    return { id, expiresAt: row.expiresAt };
  }

  /**
   * Finds the active session for a raw session ID and slides its expiry (7 days from last use).
   * A revoked or expired session, or an unknown ID, gives null.
   */
  async find(rawId: string | undefined): Promise<ActiveSession | null> {
    if (!rawId) return null;
    const session = await this.repository.findActiveSession(hashSecret(rawId));
    if (!session) return null;
    const refreshed = await this.repository.touchSession(session.id);
    return {
      principal: { kind: session.kind, id: session.subjectId },
      refreshed,
    };
  }

  /**
   * Whether the raw session ID names an active session, read only (the expiry does not slide).
   * Gives a stable key of the session, or null. The general rate limit counts a session as one client.
   */
  async identify(rawId: string | undefined): Promise<string | null> {
    if (!rawId) return null;
    const session = await this.repository.findActiveSession(hashSecret(rawId));
    return session ? session.id : null;
  }

  /** Ends the session at once. Returns who it belonged to, or null if it was not active. */
  async revoke(rawId: string | undefined): Promise<Principal | null> {
    if (!rawId) return null;
    const session = await this.repository.revokeSession(hashSecret(rawId));
    return session ? { kind: session.kind, id: session.subjectId } : null;
  }
}
