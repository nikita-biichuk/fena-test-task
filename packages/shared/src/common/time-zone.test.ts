import { describe, expect, it } from 'vitest';
import { isKnownTimeZone, timeZoneSchema } from './time-zone';

describe('isKnownTimeZone', () => {
  it('accepts IANA names, UTC and the legacy links browsers still report', () => {
    for (const name of [
      'UTC',
      'Europe/London',
      'America/Argentina/Buenos_Aires',
      'Asia/Calcutta',
    ]) {
      expect(isKnownTimeZone(name)).toBe(true);
    }
  });

  it('refuses fixed offsets, unknown names, odd shapes and long text', () => {
    for (const name of [
      '+01:00',
      'UTC+1',
      'BST',
      'CET',
      'Europe/Nowhere',
      '',
      ' Europe/London',
      'a'.repeat(65),
    ]) {
      expect(isKnownTimeZone(name)).toBe(false);
    }
  });
});

describe('timeZoneSchema', () => {
  it('defaults to UTC and keeps a valid zone as written', () => {
    expect(timeZoneSchema.parse(undefined)).toBe('UTC');
    expect(timeZoneSchema.parse('Europe/London')).toBe('Europe/London');
    expect(timeZoneSchema.safeParse('+01:00').success).toBe(false);
  });
});
