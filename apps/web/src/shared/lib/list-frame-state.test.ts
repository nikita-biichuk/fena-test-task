import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api';
import { listFrameState } from './list-frame-state';

const page = (items: number[], prevCursor: string | null, nextCursor: string | null) => ({
  items,
  prevCursor,
  nextCursor,
});

describe('listFrameState', () => {
  it('has rows when the page lists items', () => {
    expect(listFrameState(page([1], null, null), null)).toMatchObject({
      hasRows: true,
      hasWayOn: false,
    });
  });

  it('is an empty list when the page has no items and no cursor', () => {
    expect(listFrameState(page([], null, null), null)).toMatchObject({
      hasRows: false,
      hasWayOn: false,
    });
  });

  it('keeps a way on for an empty page with a cursor to either side', () => {
    expect(listFrameState(page([], 'back', null), null).hasWayOn).toBe(true);
    expect(listFrameState(page([], null, 'ahead'), null).hasWayOn).toBe(true);
  });

  it('flags only a refused cursor', () => {
    const refused = new ApiError(400, 'INVALID_CURSOR', 'bad');
    expect(listFrameState(undefined, refused).invalidCursor).toBe(true);
    expect(listFrameState(undefined, new ApiError(500, 'INTERNAL', 'x')).invalidCursor).toBe(false);
    expect(listFrameState(undefined, null).invalidCursor).toBe(false);
  });
});
