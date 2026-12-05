import { describe, expect, it } from 'vitest';
import { canonicalJson, requestHash } from './request-hash';

describe('requestHash', () => {
  it('does not depend on the order of keys, at any depth', () => {
    expect(requestHash({ a: 1, b: { c: 2, d: [1, { e: 3, f: 4 }] } })).toBe(
      requestHash({ b: { d: [1, { f: 4, e: 3 }], c: 2 }, a: 1 }),
    );
  });

  it('changes when a value changes', () => {
    expect(requestHash({ simulate: 'success' })).not.toBe(requestHash({ simulate: 'failure' }));
  });

  it('keeps array order and ignores undefined members', () => {
    expect(requestHash([1, 2])).not.toBe(requestHash([2, 1]));
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});
