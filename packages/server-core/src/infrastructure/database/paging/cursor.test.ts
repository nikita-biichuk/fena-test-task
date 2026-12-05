import { describe, expect, it } from 'vitest';
import { InvalidCursorError } from '../../errors';
import {
  decodeCursor,
  encodeCursor,
  filterHash,
  isValidKey,
  type CursorBinding,
  type CursorBoundary,
} from './cursor';

const binding: CursorBinding = {
  scope: 'admin.orders',
  sort: 'createdAt',
  dir: 'desc',
  filters: { status: 'paid', search: undefined },
};
const types = { sortType: 'timestamptz', idType: 'uuid' } as const;
const boundary: CursorBoundary = {
  mode: 'after',
  sortKey: '2026-12-04 10:00:00.123456+00',
  idKey: '0b4c6d52-6a86-4d80-9d33-9d2f6a2b0a11',
  inclusive: false,
};

describe('list cursors', () => {
  it('round trips a boundary and keeps microseconds as text', () => {
    const cursor = encodeCursor(binding, boundary);
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+\.[0-9a-f]{12}$/);
    expect(decodeCursor(cursor, binding, types)).toEqual(boundary);
    const before = { ...boundary, mode: 'before', sortKey: null, inclusive: true } as const;
    expect(decodeCursor(encodeCursor(binding, before), binding, types)).toEqual(before);
  });

  it('hashes filters regardless of key order and ignores undefined values', () => {
    expect(filterHash('a', { x: 1, y: 'b' })).toBe(filterHash('a', { y: 'b', x: 1, z: undefined }));
    expect(filterHash('a', { x: 1 })).not.toBe(filterHash('a', { x: 2 }));
    expect(filterHash('a', { x: 1 })).not.toBe(filterHash('b', { x: 1 }));
  });

  it('refuses a cursor made for another sort, direction, filter or list', () => {
    const cursor = encodeCursor(binding, boundary);
    for (const other of [
      { ...binding, sort: 'totalMinor' },
      { ...binding, dir: 'asc' as const },
      { ...binding, filters: { status: 'pending' } },
      { ...binding, filters: {} },
      { ...binding, scope: 'admin.transactions' },
    ]) {
      expect(() => decodeCursor(cursor, other, types)).toThrow(InvalidCursorError);
    }
  });

  it('refuses garbage, a cut cursor and a damaged one', () => {
    const cursor = encodeCursor(binding, boundary);
    const [body = '', sum = ''] = cursor.split('.');
    for (const bad of [
      '',
      'garbage',
      '.',
      `${body}`,
      `${body}.`,
      `${body}.${sum}.extra`,
      cursor.slice(0, -2),
      `${body.slice(1)}.${sum}`,
      `${body}.${'0'.repeat(12)}`,
      `${Buffer.from('{"s":1}').toString('base64url')}.${sum}`,
    ]) {
      expect(() => decodeCursor(bad, binding, types), bad).toThrow(InvalidCursorError);
    }
  });

  it('refuses a well signed cursor whose values do not fit the column types', () => {
    for (const bad of [
      { ...boundary, sortKey: 'yesterday' },
      { ...boundary, sortKey: "2026-12-04'; drop table orders;--" },
      { ...boundary, idKey: 'not-a-uuid' },
      { ...boundary, idKey: '1' },
    ]) {
      expect(() => decodeCursor(encodeCursor(binding, bad), binding, types)).toThrow(
        InvalidCursorError,
      );
    }
  });

  it('checks each key against its SQL type', () => {
    expect(isValidKey('2026-12-04 10:00:00.123456+00', 'timestamptz')).toBe(true);
    expect(isValidKey('2026-12-04T10:00:00Z', 'timestamptz')).toBe(true);
    expect(isValidKey('infinity', 'timestamptz')).toBe(true);
    expect(isValidKey('12 o clock', 'timestamptz')).toBe(false);
    expect(isValidKey('42', 'integer')).toBe(true);
    expect(isValidKey('2147483648', 'integer')).toBe(false);
    expect(isValidKey('4.2', 'integer')).toBe(false);
    expect(isValidKey('9007199254740993', 'bigint')).toBe(true);
    expect(isValidKey('x', 'bigint')).toBe(false);
    expect(isValidKey('x'.repeat(501), 'text')).toBe(false);
    expect(isValidKey('lamp', 'text')).toBe(true);
  });
});
