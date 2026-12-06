import { describe, expect, it, vi } from 'vitest';
import { purgeInBatches } from './purge';

describe('purgeInBatches', () => {
  it('stops after the first short batch and adds the batches up', async () => {
    const deleteBatch = vi
      .fn()
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(5)
      .mockResolvedValue(2);
    expect(await purgeInBatches(deleteBatch, { batchSize: 5, maxBatches: 10 })).toBe(12);
    expect(deleteBatch).toHaveBeenCalledTimes(3);
    expect(deleteBatch).toHaveBeenCalledWith(5);
  });

  it('stops at once when there is nothing to delete', async () => {
    const deleteBatch = vi.fn().mockResolvedValue(0);
    expect(await purgeInBatches(deleteBatch, { batchSize: 5, maxBatches: 10 })).toBe(0);
    expect(deleteBatch).toHaveBeenCalledTimes(1);
  });

  it('never runs more batches than the cap, however many rows are left', async () => {
    const deleteBatch = vi.fn().mockResolvedValue(5);
    expect(await purgeInBatches(deleteBatch, { batchSize: 5, maxBatches: 3 })).toBe(15);
    expect(deleteBatch).toHaveBeenCalledTimes(3);
  });

  it('passes a database error on and keeps the count of nothing', async () => {
    const deleteBatch = vi.fn().mockRejectedValue(new Error('connection lost'));
    await expect(purgeInBatches(deleteBatch, { batchSize: 5, maxBatches: 3 })).rejects.toThrow(
      'connection lost',
    );
  });
});
