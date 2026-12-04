import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atLeast } from './min-duration';

describe('atLeast', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits out the rest of the minimum when the work is quicker', async () => {
    let done = false;
    const pending = atLeast(400, () => Promise.resolve('ok')).then((value) => {
      done = true;
      return value;
    });
    await vi.advanceTimersByTimeAsync(399);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBe('ok');
  });

  it('adds no wait when the work already took longer', async () => {
    const pending = atLeast(100, async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return 'slow';
    });
    await vi.advanceTimersByTimeAsync(150);
    expect(await pending).toBe('slow');
  });

  it('passes an error through without waiting', async () => {
    await expect(atLeast(400, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
  });
});
