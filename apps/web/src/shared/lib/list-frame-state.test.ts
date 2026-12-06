import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api';
import { listFrameState } from './list-frame-state';

const ok = (data: ReturnType<typeof page>) => ({ data, isError: false, error: null });
const failed = (error: unknown) => ({ data: undefined, isError: true, error });

const page = (items: number[], prevCursor: string | null, nextCursor: string | null) => ({
  items,
  prevCursor,
  nextCursor,
});

describe('listFrameState', () => {
  it('has rows when the page lists items', () => {
    expect(listFrameState(ok(page([1], null, null)))).toMatchObject({
      hasRows: true,
      hasWayOn: false,
    });
  });

  it('is an empty list when the page has no items and no cursor', () => {
    expect(listFrameState(ok(page([], null, null)))).toMatchObject({
      hasRows: false,
      hasWayOn: false,
    });
  });

  it('keeps a way on for an empty page with a cursor to either side', () => {
    expect(listFrameState(ok(page([], 'back', null))).hasWayOn).toBe(true);
    expect(listFrameState(ok(page([], null, 'ahead'))).hasWayOn).toBe(true);
  });

  it('flags only a refused cursor', () => {
    const refused = new ApiError(400, 'INVALID_CURSOR', 'bad');
    expect(listFrameState(failed(refused)).invalidCursor).toBe(true);
    expect(listFrameState(failed(new ApiError(500, 'INTERNAL', 'x'))).invalidCursor).toBe(false);
    expect(listFrameState({ data: undefined, isError: false, error: null }).invalidCursor).toBe(
      false,
    );
  });
});
