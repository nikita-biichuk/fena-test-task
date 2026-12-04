import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerGracefulShutdown } from './shutdown';

describe('registerGracefulShutdown', () => {
  let exit: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    process.removeAllListeners('SIGTERM');
    process.removeAllListeners('SIGINT');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('exits with 0 after a clean close and closes only once for two signals', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    registerGracefulShutdown({ close });

    process.emit('SIGTERM');
    process.emit('SIGINT');
    await vi.advanceTimersByTimeAsync(0);

    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('exits with 1 when close hangs past the timeout', async () => {
    registerGracefulShutdown({ close: () => new Promise<void>(() => undefined) }, 1000);

    process.emit('SIGTERM');
    await vi.advanceTimersByTimeAsync(999);
    expect(exit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
