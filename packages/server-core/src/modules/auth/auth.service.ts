import { Injectable, Logger } from '@nestjs/common';
import {
  LOGIN_LINK_TTL_MINUTES,
  LOGIN_SUSPENDED_MESSAGE,
  type AuditMetadata,
  type AuthKind,
  type CustomerStatus,
  type LoginLinkErrorCode,
  type SessionUser,
} from '@fena-test-task/shared';
import { AdminAccountsService } from '../admin-accounts';
import { AuditService, originMetadata, type RequestOrigin } from '../audit';
import { ApiConfig } from '../../infrastructure/config';
import { CustomersService } from '../customers';
import { TransactionRunner } from '../../infrastructure/database';
import { UnauthorizedError } from '../../infrastructure/errors';
import { OutboxService } from '../notifications';
import { AuthRepository } from './auth.repository';
import { buildLoginLink } from './domain/login-link';
import { LOGIN_LINK_MIN_DURATION_MS } from './domain/login-limits';
import { generateSecret, hashSecret, refusalReason } from './domain/secrets';
import { atLeast } from './min-duration';
import { SessionService, type OpenedSession, type Principal } from './session/session.service';

interface LoginSubject {
  id: string;
  name: string;
  email: string;
  /** Admins have none: only a customer can be suspended. */
  status?: CustomerStatus;
  suspendedAt?: Date | null;
}

const REFUSAL_MESSAGES: Record<LoginLinkErrorCode, string> = {
  LOGIN_LINK_INVALID: 'This login link is not valid. Request a new one.',
  LOGIN_LINK_USED: 'This login link was already used. Request a new one.',
  LOGIN_LINK_EXPIRED: 'This login link has expired. Request a new one.',
  LOGIN_ACCOUNT_SUSPENDED: LOGIN_SUSPENDED_MESSAGE,
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: ApiConfig,
    private readonly repository: AuthRepository,
    private readonly sessions: SessionService,
    private readonly customers: CustomersService,
    private readonly admins: AdminAccountsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  // Nothing visible for an unknown email: the caller answers the same either way, and not before
  // a fixed minimum time, so the response time does not reveal whether the account exists.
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
    const found = await this.findSubjectByEmail(kind, input.email);
    const metadata = this.originMetadata(kind, origin);

    const link = await this.transactions.run(async () => {
      // The read above ran outside the transaction, so a suspension or deletion may have committed
      // since: the row is read again under the customer lock and its email and name are the ones used.
      const subject = found && (await this.lockSubject(kind, found));
      if (!subject) {
        await this.audit.record({
          action: 'auth.login_link_requested',
          outcome: 'failure',
          actor: { type: 'anonymous' },
          metadata: { ...metadata, reason: 'no_account' },
        });
        return null;
      }
      if (subject.status === 'suspended') {
        await this.queueSuspendedNotice(subject, metadata);
        return null;
      }
      return this.queueLoginLink(kind, subject, input.next, metadata);
    });

    // Development aid only: a logged login link is a credential, so never enable it in production.
    if (link && this.config.authLogMagicLinks) {
      this.logger.log(`Login link for ${kind} (AUTH_LOG_MAGIC_LINKS): ${link}`);
    }
  }

  private async queueLoginLink(
    kind: AuthKind,
    subject: LoginSubject,
    next: string | undefined,
    metadata: AuditMetadata,
  ): Promise<string> {
    const token = generateSecret();
    await this.repository.insertLoginToken({
      tokenHash: hashSecret(token),
      kind,
      subjectId: subject.id,
    });
    const link = buildLoginLink(this.webOrigin(), kind, token, next);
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
  }

  // The notice goes through the outbox like a login link would, so the work and the answer of a
  // suspended account match those of an active one. No login token exists for it. It is queued once
  // per suspension: anyone who knows the address can ask, so repeating it would only be a way to
  // mail a suspended customer (two requests at the same moment can still both pass, which the
  // per address limit bounds).
  private async queueSuspendedNotice(
    subject: LoginSubject,
    metadata: AuditMetadata,
  ): Promise<void> {
    const target = { type: 'customer', id: subject.id } as const;
    const alreadyTold =
      subject.suspendedAt != null &&
      (await this.outbox.hasQueuedSince('account_suspended', target, subject.suspendedAt));
    if (!alreadyTold) {
      await this.outbox.enqueue({
        type: 'account_suspended',
        to: subject.email,
        variables: { name: subject.name },
        target,
      });
    }
    await this.audit.record({
      action: 'auth.login_link_requested',
      outcome: 'failure',
      actor: { type: 'anonymous' },
      target,
      metadata: {
        ...metadata,
        reason: 'suspended',
        ...(alreadyTold ? { noticeSkipped: true } : {}),
      },
    });
  }

  // The token is consumed in the transaction that opens the session, so it can never open two.
  async createSession(
    kind: AuthKind,
    token: string,
    origin: RequestOrigin,
  ): Promise<{ session: OpenedSession; user: SessionUser }> {
    const tokenHash = hashSecret(token);
    const outcome = await this.transactions.run(async () => {
      const consumed = await this.repository.consumeLoginToken(tokenHash, kind);
      if (!consumed) return null;
      // The link is spent either way: it was made for an account that could still log in. The
      // customer is locked first, so a suspension or deletion committing meanwhile either waits for
      // this session (and then revokes it) or has committed before the status is read.
      if (await this.isSuspended(kind, consumed.subjectId)) {
        return {
          refused: 'LOGIN_ACCOUNT_SUSPENDED' as const,
          subjectId: consumed.subjectId,
        };
      }
      const user = await this.userFor({ kind, id: consumed.subjectId });
      if (!user) {
        return { refused: 'LOGIN_LINK_INVALID' as const, subjectId: consumed.subjectId };
      }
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

    const stored = outcome ? undefined : await this.repository.findLoginToken(tokenHash);
    const reason = outcome?.refused ?? refusalReason(stored, kind);
    // Aimed at the account the link was made for, when it is known, so "my link does not work"
    // shows up in that customer's history. A token of the other kind or an unknown one names nobody.
    const subjectId = outcome?.subjectId ?? (stored?.kind === kind ? stored.subjectId : undefined);
    await this.audit.record({
      action: 'auth.login_failed',
      outcome: 'failure',
      actor: { type: 'anonymous' },
      ...(subjectId ? { target: { type: kind, id: subjectId } } : {}),
      metadata: { ...this.originMetadata(kind, origin), reason },
    });
    throw new UnauthorizedError(REFUSAL_MESSAGES[reason], { code: reason });
  }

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

  async userFor(principal: Principal): Promise<SessionUser | null> {
    if (principal.kind === 'admin') {
      const admin = await this.admins.findById(principal.id);
      return admin ? { kind: 'admin', ...admin } : null;
    }
    const customer = await this.customers.findById(principal.id);
    return customer && customer.status === 'active'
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

  // `FOR KEY SHARE` on the customer is the only lock held here (the token row inserted next is new,
  // so nothing can wait on it), so no lock order is involved and it cannot deadlock.
  private async lockSubject(kind: AuthKind, found: LoginSubject): Promise<LoginSubject | null> {
    if (kind === 'admin') return found;
    const customer = await this.customers.lockForLogin(found.id);
    return customer && customer.status !== 'deleted' ? customer : null;
  }

  private async isSuspended(kind: AuthKind, id: string): Promise<boolean> {
    if (kind === 'admin') return false;
    return (await this.customers.lockForLogin(id))?.status === 'suspended';
  }

  private findSubjectByEmail(kind: AuthKind, email: string): Promise<LoginSubject | null> {
    return kind === 'admin' ? this.admins.findByEmail(email) : this.customers.findByEmail(email);
  }

  private webOrigin(): string {
    return this.config.webOrigins[0] as string;
  }

  private originMetadata(kind: AuthKind, origin: RequestOrigin) {
    return { kind, ...originMetadata(origin) };
  }
}
