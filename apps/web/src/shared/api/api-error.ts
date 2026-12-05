/** Callers branch on the stable `code` and never on message text. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds: number | null = null,
    /** For extension members such as the fresh `quote` of a 409. */
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

export const NETWORK_ERROR_MESSAGE =
  'We could not reach the server. Check your connection and try again.';

export const SERVER_ERROR_MESSAGE = 'Something went wrong on our side. Try again in a moment.';

export const ADMIN_SESSION_ENDED_MESSAGE = 'Your admin session ended. Log in again.';

/** For a customer or guest whose session is gone; the admin screens use the admin text. */
export const SESSION_ENDED_MESSAGE = 'Your session ended. Log in again.';

export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests, try again in a moment.';

/** Whichever limit it came from. */
export function isRateLimited(error: unknown): error is ApiError {
  return isApiError(error) && error.status === 429;
}

/** The 429 text: "a moment" for a short wait, else the minutes from `Retry-After`. */
export function rateLimitedMessage(error: ApiError): string {
  const seconds = error.retryAfterSeconds;
  if (seconds !== null && seconds > 90) {
    return `Too many requests, try again in ${Math.ceil(seconds / 60)} minutes.`;
  }
  return TOO_MANY_REQUESTS_MESSAGE;
}

interface CommonMessageOptions {
  /** Said for a 404; without it a 404 falls through to `fallback`. */
  notFound?: string;
  /** Said when nothing more specific matches, instead of the generic server error. */
  fallback?: string;
  /** Said for a 401 or 403, instead of the admin text (for a screen a customer or guest uses). */
  sessionEnded?: string;
}

/** The message for failures every action shares: 429, ended session, 404, network, else a fallback. */
export function commonApiErrorMessage(error: unknown, options: CommonMessageOptions = {}): string {
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error) && (error.status === 401 || error.status === 403)) {
    return options.sessionEnded ?? ADMIN_SESSION_ENDED_MESSAGE;
  }
  if (options.notFound && isApiError(error) && error.status === 404) return options.notFound;
  if (isApiError(error, 'NETWORK_ERROR')) {
    return NETWORK_ERROR_MESSAGE;
  }
  return options.fallback ?? SERVER_ERROR_MESSAGE;
}
