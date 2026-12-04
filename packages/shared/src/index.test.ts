import { describe, expect, it } from 'vitest';
import { APP_NAME, appInfoSchema } from './index';

describe('shared contracts', () => {
  it('accepts a valid app info payload', () => {
    expect(appInfoSchema.parse({ name: APP_NAME, status: 'ok' })).toEqual({
      name: APP_NAME,
      status: 'ok',
    });
  });

  it('rejects an invalid payload', () => {
    expect(appInfoSchema.safeParse({ name: '', status: 'down' }).success).toBe(false);
  });
});
