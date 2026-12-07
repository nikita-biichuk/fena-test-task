import type { Job } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import type { EmailDeliveryService } from './email-delivery.service';
import type { EmailJobData } from './email-job';
import { EmailProcessor } from './email.processor';

function setup() {
  const delivery = {
    deliver: vi.fn().mockRejectedValue(new Error('smtp down')),
    recordFailure: vi.fn().mockResolvedValue(undefined),
  };
  const processor = new EmailProcessor(delivery as unknown as EmailDeliveryService, {
    attempts: 5,
  });
  const jobWith = (counts: { attemptsMade: number; attemptsStarted: number }) =>
    ({ data: { outboxId: 'row-1' }, opts: {}, ...counts }) as unknown as Job<EmailJobData>;
  return { delivery, processor, jobWith };
}

describe('EmailProcessor', () => {
  it('treats only the fifth failure as the last attempt', async () => {
    const { delivery, processor, jobWith } = setup();
    await expect(
      processor.process(jobWith({ attemptsMade: 3, attemptsStarted: 4 })),
    ).rejects.toThrow();
    expect(delivery.recordFailure).toHaveBeenLastCalledWith('row-1', expect.any(Error), false, 0);
    await expect(
      processor.process(jobWith({ attemptsMade: 4, attemptsStarted: 5 })),
    ).rejects.toThrow();
    expect(delivery.recordFailure).toHaveBeenLastCalledWith('row-1', expect.any(Error), true, 0);
  });

  it('passes the wait before the next attempt, so the relay does not take a waiting row for a lost one', async () => {
    const delivery = {
      deliver: vi.fn().mockRejectedValue(new Error('smtp down')),
      recordFailure: vi.fn().mockResolvedValue(undefined),
    };
    const processor = new EmailProcessor(delivery as unknown as EmailDeliveryService, {
      attempts: 10,
      backoff: { type: 'capped-exponential', delay: 30_000 },
    });
    const job = { data: { outboxId: 'row-1' }, opts: {}, attemptsMade: 2, attemptsStarted: 3 };
    await expect(processor.process(job as unknown as Job<EmailJobData>)).rejects.toThrow();
    expect(delivery.recordFailure).toHaveBeenLastCalledWith(
      'row-1',
      expect.any(Error),
      false,
      120_000,
    );
  });

  it('does not count a stalled restart as an attempt', async () => {
    const { delivery, processor, jobWith } = setup();
    // One stall: the job became active 5 times but failed only 3 times, so a retry is left.
    await expect(
      processor.process(jobWith({ attemptsMade: 3, attemptsStarted: 5 })),
    ).rejects.toThrow();
    expect(delivery.recordFailure).toHaveBeenLastCalledWith('row-1', expect.any(Error), false, 0);
  });
});
