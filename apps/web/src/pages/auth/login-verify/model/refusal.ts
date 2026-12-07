import {
  LOGIN_LINK_TTL_MINUTES,
  LOGIN_SUSPENDED_MESSAGE,
  type LoginLinkErrorCode,
} from '@fena-test-task/shared';
import { hasFieldErrors, isApiError, isRateLimited, rateLimitedMessage } from '@/shared/api';

export interface Refusal {
  title: string;
  description: string;
  /** False for a network failure, where trying the same link again can work. */
  needsNewLink: boolean;
  /** True when nothing the visitor does here helps (a suspended account): the page shows the text and the shell's own way back. */
  final?: true;
  /** True when the visitor is told how to reach support, so the page adds the link. */
  support?: true;
}

const LINK_REFUSALS: Record<LoginLinkErrorCode, Refusal> = {
  LOGIN_LINK_USED: {
    title: 'This link was already used',
    description: 'Each login link works once. Request a new one to log in.',
    needsNewLink: true,
  },
  LOGIN_LINK_EXPIRED: {
    title: 'This link has expired',
    description: `Login links last ${LOGIN_LINK_TTL_MINUTES} minutes. Request a new one to log in.`,
    needsNewLink: true,
  },
  LOGIN_LINK_INVALID: {
    title: 'This link is not valid',
    description: 'It may have been cut short when it was copied. Request a new one to log in.',
    needsNewLink: true,
  },
  LOGIN_ACCOUNT_SUSPENDED: {
    title: 'This account is suspended',
    description: LOGIN_SUSPENDED_MESSAGE,
    needsNewLink: false,
    final: true,
    support: true,
  },
};

export function refusalFor(error: unknown): Refusal {
  if (isApiError(error)) {
    const known = LINK_REFUSALS[error.code as LoginLinkErrorCode];
    if (known) return known;
    // A token cut short by a mail client fails the schema before the server looks it up; it is the
    // same refusal as an unknown link, not a fault on our side.
    if (hasFieldErrors(error, ['token'])) return LINK_REFUSALS.LOGIN_LINK_INVALID;
    if (isRateLimited(error)) {
      return {
        title: 'Too many requests',
        description: rateLimitedMessage(error),
        needsNewLink: false,
      };
    }
    if (isApiError(error, 'NETWORK_ERROR')) {
      return {
        title: 'We could not reach the server',
        description: 'Check your connection, then try again. Your link has not been used.',
        needsNewLink: false,
      };
    }
  }
  return {
    title: 'We could not log you in',
    description: 'Something went wrong on our side. Try again, or request a new link.',
    needsNewLink: true,
  };
}

export const MISSING_TOKEN: Refusal = LINK_REFUSALS.LOGIN_LINK_INVALID;
