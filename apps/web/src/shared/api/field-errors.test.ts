import { describe, expect, it } from 'vitest';
import { ApiError } from './api-error';
import { hasFieldErrors } from './field-errors';

const refused = (errors?: unknown) =>
  new ApiError(400, 'VALIDATION_FAILED', 'x', null, errors === undefined ? {} : { errors });

describe('hasFieldErrors', () => {
  it('is true for any named field when none are asked for', () => {
    expect(hasFieldErrors(refused([{ path: 'a', message: 'm' }]))).toBe(true);
  });

  it('is false for a refusal with no path, no list, or another code', () => {
    expect(hasFieldErrors(refused([{ message: 'm' }]))).toBe(false);
    expect(hasFieldErrors(refused())).toBe(false);
    expect(hasFieldErrors(new ApiError(500, 'INTERNAL', 'x', null, { errors: [] }))).toBe(false);
    expect(hasFieldErrors(new Error('x'))).toBe(false);
  });

  it('only counts the fields asked for', () => {
    const error = refused([{ path: 'type', message: 'm' }]);
    expect(hasFieldErrors(error, ['subject', 'bodyMarkdown'])).toBe(false);
    expect(hasFieldErrors(error, ['type'])).toBe(true);
  });
});
