import { createHash } from 'node:crypto';
import { isUuid, type SortDirection } from '@fena-test-task/shared';
import { InvalidCursorError } from '../../errors';

export type KeysetType = 'timestamptz' | 'integer' | 'bigint' | 'text' | 'uuid';

type CursorMode = 'after' | 'before';

export interface CursorBoundary {
  mode: CursorMode;
  /** Postgres' text for the value, `null` for a NULL, which sorts as the largest value. */
  sortKey: string | null;
  idKey: string;
  /**
   * True for the cursor of an empty page: it includes the boundary row, in case it still exists.
   */
  inclusive: boolean;
}

export interface CursorBinding {
  scope: string;
  sort: string;
  dir: SortDirection;
  filters: Record<string, unknown>;
}

interface CursorPayload {
  s: string;
  d: SortDirection;
  h: string;
  m: 'a' | 'b';
  k: string | null;
  i: string;
  e: 0 | 1;
}

const CHECKSUM_LENGTH = 12;
const HASH_LENGTH = 16;
const TEXT_KEY_MAX_LENGTH = 500;

const TIMESTAMP_KEY =
  /^(?:-?infinity|\d{4,}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::\d{2})?)?)$/;

const INT_MAX = 2_147_483_647;

export function isValidKey(value: string, type: KeysetType): boolean {
  switch (type) {
    case 'timestamptz':
      return TIMESTAMP_KEY.test(value);
    case 'integer':
      return /^-?\d{1,10}$/.test(value) && Math.abs(Number(value)) <= INT_MAX;
    case 'bigint':
      return /^-?\d{1,18}$/.test(value);
    case 'uuid':
      return isUuid(value);
    case 'text':
      return value.length <= TEXT_KEY_MAX_LENGTH;
  }
}

/** Key order and undefined values do not change the hash. */
export function filterHash(scope: string, filters: Record<string, unknown>): string {
  const sorted = Object.keys(filters)
    .filter((name) => filters[name] !== undefined)
    .sort()
    .map((name) => [name, filters[name]]);
  return createHash('sha256')
    .update(JSON.stringify([scope, sorted]))
    .digest('hex')
    .slice(0, HASH_LENGTH);
}

function checksum(body: string): string {
  return createHash('sha256').update(body).digest('hex').slice(0, CHECKSUM_LENGTH);
}

/**
 * The checksum only catches a cut or damaged cursor. It is not a secret: a hand made cursor can
 * only move to another position of the same list.
 */
export function encodeCursor(binding: CursorBinding, boundary: CursorBoundary): string {
  const payload: CursorPayload = {
    s: binding.sort,
    d: binding.dir,
    h: filterHash(binding.scope, binding.filters),
    m: boundary.mode === 'after' ? 'a' : 'b',
    k: boundary.sortKey,
    i: boundary.idKey,
    e: boundary.inclusive ? 1 : 0,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${checksum(body)}`;
}

function isPayload(value: unknown): value is CursorPayload {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.s === 'string' &&
    (p.d === 'asc' || p.d === 'desc') &&
    typeof p.h === 'string' &&
    (p.m === 'a' || p.m === 'b') &&
    (p.k === null || typeof p.k === 'string') &&
    typeof p.i === 'string' &&
    (p.e === 0 || p.e === 1)
  );
}

export function decodeCursor(
  cursor: string,
  binding: CursorBinding,
  types: { sortType: KeysetType; idType: KeysetType },
): CursorBoundary {
  const parts = cursor.split('.');
  const [body, sum] = parts;
  if (parts.length !== 2 || !body || sum !== checksum(body)) throw new InvalidCursorError();
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidCursorError();
  }
  if (!isPayload(payload)) throw new InvalidCursorError();
  if (
    payload.s !== binding.sort ||
    payload.d !== binding.dir ||
    payload.h !== filterHash(binding.scope, binding.filters)
  ) {
    throw new InvalidCursorError();
  }
  if (payload.k !== null && !isValidKey(payload.k, types.sortType)) throw new InvalidCursorError();
  if (!isValidKey(payload.i, types.idType)) throw new InvalidCursorError();
  return {
    mode: payload.m === 'a' ? 'after' : 'before',
    sortKey: payload.k,
    idKey: payload.i,
    inclusive: payload.e === 1,
  };
}
