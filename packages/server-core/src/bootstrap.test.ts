import { afterEach, describe, expect, it, vi } from 'vitest';
import { runMain } from './bootstrap';
import { ConfigError } from './infrastructure/config';

describe('runMain', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prints the message of a failed startup and exits with code 1', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const print = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    runMain(() => Promise.reject(new ConfigError(['DATABASE_URL is required'])));
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));

    expect(print.mock.calls.flat().join('\n')).toContain('DATABASE_URL is required');
  });

  it('does nothing when startup succeeds', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    let started = false;
    runMain(async () => {
      started = true;
    });
    await vi.waitFor(() => expect(started).toBe(true));
    expect(exit).not.toHaveBeenCalled();
  });
});
