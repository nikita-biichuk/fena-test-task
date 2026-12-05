import { LOGIN_LINK_TTL_MINUTES, type LoginLinkErrorCode } from '@fena-test-task/shared';
import { isApiError, isRateLimited, rateLimitedMessage } from '@/shared/api';

/** What to tell someone whose login link could not be used, and whether a new link will help. */
export interface Refusal {
  title: string;
  description: string;
  /** A new link fixes it. False for a network failure, where trying the same link again can work. */
  needsNewLink: boolean;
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
};

/** The message for a failed attempt to open a session. */
export function refusalFor(error: unknown): Refusal {
  if (isApiError(error)) {
    const known = LINK_REFUSALS[error.code as LoginLinkErrorCode];
    if (known) return known;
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

/** The refusal for a page opened without a token in its address. */
export const MISSING_TOKEN: Refusal = LINK_REFUSALS.LOGIN_LINK_INVALID;
