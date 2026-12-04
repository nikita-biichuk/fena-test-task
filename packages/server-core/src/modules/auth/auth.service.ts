import { Injectable, Logger } from '@nestjs/common';
import {
  LOGIN_LINK_TTL_MINUTES,
  normalizeEmail,
  type AuthKind,
  type LoginLinkErrorCode,
  type SessionUser,
} from '@fena-test-task/shared';
import { AdminsService } from '../admins';
import { AuditService } from '../audit';
import { AppConfig } from '../config';
import { CustomersService } from '../customers';
import { TransactionRunner } from '../database';
import { UnauthorizedError } from '../errors';
import { OutboxService } from '../notifications';
import { AuthRepository } from './auth.repository';
import { buildLoginLink } from './domain/login-link';
import { LOGIN_LINK_MIN_DURATION_MS } from './domain/login-limits';
import { generateSecret, hashSecret, loginTokenExpiry, refusalReason } from './domain/secrets';
import { atLeast } from './min-duration';
import { SessionService, type OpenedSession, type Principal } from './session.service';

/** Where a request came from, for the audit log. */
export interface RequestOrigin {
  ip?: string;
  userAgent?: string;
}

/** A person who can log in: what the login needs to address and greet them. */
interface LoginSubject {
  id: string;
  name: string;
  email: string;
}

const REFUSAL_MESSAGES: Record<LoginLinkErrorCode, string> = {
  LOGIN_LINK_INVALID: 'This login link is not valid. Request a new one.',
  LOGIN_LINK_USED: 'This login link was already used. Request a new one.',
  LOGIN_LINK_EXPIRED: 'This login link has expired. Request a new one.',
};

/** Magic link login for customers and admins: issuing links, trading them for sessions, logging out. */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly repository: AuthRepository,
    private readonly sessions: SessionService,
    private readonly customers: CustomersService,
    private readonly admins: AdminsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /**
   * Sends a login link when the email belongs to an account of this kind, and does nothing visible
   * when it does not: the caller answers the same either way, and not before a fixed minimum
   * time has passed, so the response time does not reveal whether the account exists. Both
   * outcomes are audited.
   */
  requestLoginLink(
    kind: AuthKind,
    input: { email: string; next?: string },
    origin: RequestOrigin,
  ): Promise<void> {
    return atLeast(LOGIN_LINK_MIN_DURATION_MS, () => this.issueLoginLink(kind, input, origin));
  }

  private async issueLoginLink(
    kind: AuthKind,
    input: { email: string; next?: string },
    origin: RequestOrigin,
  ): Promise<void> {
    const subject = await this.findSubjectByEmail(kind, normalizeEmail(input.email));
    const metadata = this.originMetadata(kind, origin);

    const link = await this.transactions.run(async () => {
      if (!subject) {
        await this.audit.record({
          action: 'auth.login_link_requested',
          outcome: 'failure',
          actor: { type: 'anonymous' },
          metadata: { ...metadata, reason: 'no_account' },
        });
        return null;
      }
      const token = generateSecret();
      await this.repository.insertLoginToken({
        tokenHash: hashSecret(token),
        kind,
        subjectId: subject.id,
        expiresAt: loginTokenExpiry(new Date()),
      });
      const link = buildLoginLink(this.webOrigin(), kind, token, input.next);
      await this.outbox.enqueue({
        type: 'magic_link',
        to: subject.email,
        variables: { name: subject.name, link, expiresInMinutes: LOGIN_LINK_TTL_MINUTES },
        target: { type: kind, id: subject.id },
      });
      await this.audit.record({
        action: 'auth.login_link_requested',
        actor: { type: 'anonymous' },
        target: { type: kind, id: subject.id },
        metadata,
      });
      return link;
    });

    // Development aid only: never reached unless AUTH_LOG_MAGIC_LINKS=true.
    if (link && this.config.authLogMagicLinks) {
      this.logger.log(`Login link for ${kind} (AUTH_LOG_MAGIC_LINKS): ${link}`);
    }
  }

  /**
   * Trades a login token for a session. The token is consumed in the same transaction that opens
   * the session. A token that is used, expired, altered or for the other kind of login is refused
   * with its own error code and creates no session.
   */
  async createSession(
    kind: AuthKind,
    token: string,
    origin: RequestOrigin,
  ): Promise<{ session: OpenedSession; user: SessionUser }> {
    const tokenHash = hashSecret(token);
    const outcome = await this.transactions.run(async () => {
      const consumed = await this.repository.consumeLoginToken(tokenHash, kind);
      if (!consumed) return null;
      const user = await this.userFor({ kind, id: consumed.subjectId });
      if (!user) return { refused: 'LOGIN_LINK_INVALID' as const };
      const session = await this.sessions.open({ kind, id: user.id });
      await this.audit.record({
        action: 'auth.login_succeeded',
        actor: { type: kind, id: user.id },
        target: { type: kind, id: user.id },
        metadata: this.originMetadata(kind, origin),
      });
      return { session, user };
    });

    if (outcome && !('refused' in outcome)) return outcome;

    const reason =
      outcome?.refused ??
      refusalReason(await this.repository.findLoginToken(tokenHash), kind, new Date());
    await this.audit.record({
      action: 'auth.login_failed',
      outcome: 'failure',
      actor: { type: 'anonymous' },
      metadata: { ...this.originMetadata(kind, origin), reason },
    });
    throw new UnauthorizedError(REFUSAL_MESSAGES[reason], { code: reason });
  }

  /** Ends a session at once. Idempotent: an unknown or already ended session is a no-op. */
  async logout(rawSessionId: string | undefined, origin: RequestOrigin): Promise<void> {
    await this.transactions.run(async () => {
      const principal = await this.sessions.revoke(rawSessionId);
      if (!principal) return;
      await this.audit.record({
        action: 'auth.logout',
        actor: { type: principal.kind, id: principal.id },
        target: { type: principal.kind, id: principal.id },
        metadata: this.originMetadata(principal.kind, origin),
      });
    });
  }

  /** The person a session belongs to, as the web app shows them. Null if they no longer exist. */
  async userFor(principal: Principal): Promise<SessionUser | null> {
    if (principal.kind === 'admin') {
      const admin = await this.admins.findById(principal.id);
      return admin ? { kind: 'admin', ...admin } : null;
    }
    const customer = await this.customers.findById(principal.id);
    return customer
      ? {
          kind: 'customer',
          id: customer.id,
          name: customer.name,
          email: customer.email,
          deliveryCountry: customer.deliveryCountry,
          orderCurrency: customer.orderCurrency,
        }
      : null;
  }

  private findSubjectByEmail(kind: AuthKind, email: string): Promise<LoginSubject | null> {
    return kind === 'admin' ? this.admins.findByEmail(email) : this.customers.findByEmail(email);
  }

  /** The origin the links point to: the first allowed web origin. */
  private webOrigin(): string {
    return this.config.webOrigins[0] as string;
  }

  private originMetadata(kind: AuthKind, origin: RequestOrigin) {
    return {
      kind,
      ...(origin.ip ? { ip: origin.ip } : {}),
      ...(origin.userAgent ? { userAgent: origin.userAgent.slice(0, 200) } : {}),
    };
  }
}
