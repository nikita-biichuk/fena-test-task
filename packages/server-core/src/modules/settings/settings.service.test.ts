import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit';
import type { TransactionRunner } from '../../infrastructure/database';
import { SETTINGS_CACHE_TTL_MS, SettingsService } from './settings.service';
import type { SettingsRepository } from './settings.repository';

describe('SettingsService', () => {
  it('serves the last known values when a reload fails, and recovers when the database answers', async () => {
    const findAllCommitted = vi
      .fn()
      .mockResolvedValueOnce([{ key: 'maxQuantityPerLine', value: 7 }])
      .mockRejectedValueOnce(new Error('connection refused'))
      .mockResolvedValueOnce([{ key: 'maxQuantityPerLine', value: 8 }]);
    const service = new SettingsService(
      { findAllCommitted } as unknown as SettingsRepository,
      {} as AuditService,
      {} as TransactionRunner,
    );
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    try {
      expect(await service.get('maxQuantityPerLine')).toBe(7);
      vi.setSystemTime(1_000_000 + SETTINGS_CACHE_TTL_MS + 1);
      expect(await service.get('maxQuantityPerLine')).toBe(7); // reload failed, stale value served
      expect(await service.get('maxQuantityPerLine')).toBe(8); // retried and recovered
      expect(logged).toHaveBeenCalledTimes(1);
    } finally {
      logged.mockRestore();
      vi.useRealTimers();
    }
  });

  it('still fails when there is nothing cached yet', async () => {
    const service = new SettingsService(
      {
        findAllCommitted: vi.fn().mockRejectedValue(new Error('down')),
      } as unknown as SettingsRepository,
      {} as AuditService,
      {} as TransactionRunner,
    );
    await expect(service.get('maxQuantityPerLine')).rejects.toThrow('down');
  });
});
