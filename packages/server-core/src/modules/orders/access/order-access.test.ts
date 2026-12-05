import { describe, expect, it } from 'vitest';
import { generateSecret, hashSecret } from '../../auth';
import { tokenMatches } from './order-access';

describe('order access token', () => {
  it('matches only its own hash', () => {
    const token = generateSecret();
    const hash = hashSecret(token);
    expect(tokenMatches(token, hash)).toBe(true);
    expect(tokenMatches(generateSecret(), hash)).toBe(false);
    expect(tokenMatches('', hash)).toBe(false);
    expect(tokenMatches(token, 'not hex')).toBe(false);
  });
});
