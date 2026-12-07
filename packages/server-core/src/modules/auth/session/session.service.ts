import { Injectable } from '@nestjs/common';
import type { AuthKind } from '@fena-test-task/shared';
import { AuthRepository } from '../auth.repository';
import { generateSecret, hashSecret } from '../domain/secrets';

export interface Principal {
  kind: AuthKind;
  id: string;
}

/** `id` is the raw value for the cookie, never stored. */
export interface OpenedSession {
  id: string;
  expiresAt: Date;
}

/** `refreshed` is true when its expiry slid forward just now. */
export interface ActiveSession {
  principal: Principal;
  refreshed: boolean;
}

/** Sessions live in Postgres; Redis is never the source of truth. */
@Injectable()
export class SessionService {
  constructor(private readonly repository: AuthRepository) {}

  /** Call inside the transaction that consumed the login token. */
  async open(principal: Principal): Promise<OpenedSession> {
    const id = generateSecret();
    const row = await this.repository.insertSession({
      sessionHash: hashSecret(id),
      kind: principal.kind,
      subjectId: principal.id,
    });
    return { id, expiresAt: row.expiresAt };
  }

  /** Slides the expiry forward from this use, up to the hard end an admin session has. */
  async find(rawId: string | undefined): Promise<ActiveSession | null> {
    if (!rawId) return null;
    const session = await this.repository.findActiveSession(hashSecret(rawId));
    if (!session) return null;
    const refreshed = await this.repository.touchSession(session.id, session.kind);
    return {
      principal: { kind: session.kind, id: session.subjectId },
      refreshed,
    };
  }

  // Read only, so the expiry does not slide; the key is stable,
  // so the general limit counts a session as one client.
  async identify(rawId: string | undefined): Promise<string | null> {
    if (!rawId) return null;
    const session = await this.repository.findActiveSession(hashSecret(rawId));
    return session ? session.id : null;
  }

  async revoke(rawId: string | undefined): Promise<Principal | null> {
    if (!rawId) return null;
    const session = await this.repository.revokeSession(hashSecret(rawId));
    return session ? { kind: session.kind, id: session.subjectId } : null;
  }

  /** Call inside the transaction of the change that ends access (suspension, deletion). */
  revokeAll(principal: Principal): Promise<number> {
    return this.repository.revokeAllSessions(principal.kind, principal.id);
  }
}
