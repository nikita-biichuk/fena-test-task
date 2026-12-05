import { describe, expect, it } from 'vitest';
import {
  ADMIN_SESSION_ENDED_MESSAGE,
  ApiError,
  SERVER_ERROR_MESSAGE,
  SESSION_ENDED_MESSAGE,
  TOO_MANY_REQUESTS_MESSAGE,
  commonApiErrorMessage,
  isRateLimited,
  rateLimitedMessage,
} from './api-error';

const tooMany = (retryAfter: number | null) =>
  new ApiError(429, 'RATE_LIMITED', 'Too many requests, try again in a moment.', retryAfter);

describe('the message of a 429', () => {
  it('says "Too many requests, try again in a moment" for the general limit, whatever the wait', () => {
    expect(TOO_MANY_REQUESTS_MESSAGE).toBe('Too many requests, try again in a moment.');
    for (const wait of [null, 1, 30, 60, 90]) {
      expect(rateLimitedMessage(tooMany(wait))).toBe(TOO_MANY_REQUESTS_MESSAGE);
    }
  });

  it('counts minutes when a strict limit asks for a long wait', () => {
    expect(rateLimitedMessage(tooMany(600))).toBe('Too many requests, try again in 10 minutes.');
    expect(rateLimitedMessage(tooMany(91))).toBe('Too many requests, try again in 2 minutes.');
  });

  it('is what every admin and shared message falls back to for a 429', () => {
    expect(commonApiErrorMessage(tooMany(null))).toBe(TOO_MANY_REQUESTS_MESSAGE);
    expect(commonApiErrorMessage(tooMany(null), { notFound: 'Gone.' })).toBe(
      TOO_MANY_REQUESTS_MESSAGE,
    );
  });

  it('recognises a 429 by its status, not by its code', () => {
    expect(isRateLimited(new ApiError(429, 'SOMETHING', 'x'))).toBe(true);
    expect(isRateLimited(new ApiError(400, 'RATE_LIMITED', 'x'))).toBe(false);
    expect(isRateLimited(new Error('x'))).toBe(false);
  });
});

describe('commonApiErrorMessage options', () => {
  const status = (code: number) => new ApiError(code, 'X', 'x');

  it('uses the fallback instead of the generic server text, and keeps it for nothing else', () => {
    expect(commonApiErrorMessage(status(500))).toBe(SERVER_ERROR_MESSAGE);
    expect(commonApiErrorMessage(status(500), { fallback: 'Mine.' })).toBe('Mine.');
    expect(commonApiErrorMessage(new Error('x'), { fallback: 'Mine.' })).toBe('Mine.');
    expect(commonApiErrorMessage(tooMany(null), { fallback: 'Mine.' })).toBe(
      TOO_MANY_REQUESTS_MESSAGE,
    );
  });

  it('says the admin text for an ended session unless the screen names its own', () => {
    expect(commonApiErrorMessage(status(401))).toBe(ADMIN_SESSION_ENDED_MESSAGE);
    expect(commonApiErrorMessage(status(403), { sessionEnded: SESSION_ENDED_MESSAGE })).toBe(
      SESSION_ENDED_MESSAGE,
    );
  });

  it('falls through a 404 to the fallback when no not-found text is given', () => {
    expect(commonApiErrorMessage(status(404), { fallback: 'Mine.' })).toBe('Mine.');
    expect(commonApiErrorMessage(status(404), { notFound: 'Gone.', fallback: 'Mine.' })).toBe(
      'Gone.',
    );
  });
});
