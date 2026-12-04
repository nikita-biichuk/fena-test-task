import { describe, expect, it } from 'vitest';
import { orderTimelineEntrySchema } from '@fena-test-task/shared';
import { buildTimeline, type TimelineSource } from './timeline';

const at = (second: number) => new Date(Date.UTC(2026, 11, 4, 10, 0, second));
const row = (
  second: number,
  action: string,
  metadata: Record<string, unknown> = {},
): TimelineSource => ({ occurredAt: at(second), action, metadata });

describe('buildTimeline', () => {
  it('lists created, each attempt, paid and the confirmation email in order', () => {
    const entries = buildTimeline([
      row(0, 'order.created', { ip: '1.2.3.4', userAgent: 'curl' }),
      row(5, 'payment.attempt_failed', { attempt: 1, reason: 'card_declined', amountMinor: 100 }),
      row(9, 'payment.attempt_succeeded', { attempt: 2, amountMinor: 100 }),
      row(9, 'order.paid', { amountMinor: 100 }),
      row(12, 'notification.email_sent', { attempt: 1, emailType: 'order_confirmation' }),
    ]);
    expect(entries.map((entry) => entry.kind)).toEqual([
      'created',
      'payment_attempt',
      'payment_attempt',
      'paid',
      'confirmation_email_sent',
    ]);
    expect(entries[1]).toMatchObject({
      label: 'Payment attempt 1 failed',
      outcome: 'failed',
      reason: 'card_declined',
    });
    expect(entries[2]).toMatchObject({ outcome: 'succeeded' });
    expect(entries[2]).not.toHaveProperty('reason');
  });

  it('shows an expiry, and skips other emails and unknown actions', () => {
    const entries = buildTimeline([
      row(0, 'order.created'),
      row(1, 'notification.email_sent', { emailType: 'refund_completed' }),
      row(2, 'notification.email_failed', { error: 'SMTP down' }),
      row(3, 'order.expired', { trigger: 'job' }),
      row(4, 'coupon.something_else'),
    ]);
    expect(entries.map((entry) => entry.kind)).toEqual(['created', 'expired']);
  });

  it('carries only whitelisted fields: no IP, user agent, request ID, error or amount', () => {
    const entries = buildTimeline([
      row(0, 'order.created', { ip: '1.2.3.4', userAgent: 'curl', requestId: 'req-1' }),
      row(1, 'payment.attempt_failed', {
        attempt: 1,
        reason: 'card_declined',
        error: 'provider said no',
        ip: '1.2.3.4',
        amountMinor: 5,
      }),
    ]);
    const text = JSON.stringify(entries);
    for (const secret of ['1.2.3.4', 'curl', 'req-1', 'provider said no', 'amountMinor']) {
      expect(text).not.toContain(secret);
    }
    for (const entry of entries) expect(() => orderTimelineEntrySchema.parse(entry)).not.toThrow();
    // The contract is strict: an extra field would fail validation.
    expect(() => orderTimelineEntrySchema.parse({ ...entries[0], ip: '1.2.3.4' })).toThrow();
  });

  it('drops a failure reason it does not know instead of passing text through', () => {
    const [entry] = buildTimeline([
      row(0, 'payment.attempt_failed', { attempt: 1, reason: 'free text with ip 9.9.9.9' }),
    ]);
    expect(entry).not.toHaveProperty('reason');
  });
});
