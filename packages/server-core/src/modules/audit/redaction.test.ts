import { describe, expect, it } from 'vitest';
import { DELETED_ACCOUNT_TEXT_REMOVED } from '@fena-test-task/shared';
import { redactPersonalChanges } from './redaction';

const REMOVED = DELETED_ACCOUNT_TEXT_REMOVED;

describe('redactPersonalChanges', () => {
  it('blanks the name and email before and after, and keeps every other field', () => {
    expect(
      redactPersonalChanges({
        ip: '1.2.3.4',
        changes: {
          name: { from: 'Grace', to: 'Grace H' },
          email: { from: 'grace@example.com', to: 'gh@example.com' },
          deliveryCountry: { from: 'GB', to: 'IE' },
        },
      }),
    ).toEqual({
      ip: '1.2.3.4',
      changes: {
        name: { from: REMOVED, to: REMOVED },
        email: { from: REMOVED, to: REMOVED },
        deliveryCountry: { from: 'GB', to: 'IE' },
      },
    });
  });

  it('keeps a null as null, so a row still says that a reason was set and later lifted', () => {
    expect(
      redactPersonalChanges({
        changes: { suspensionReason: { from: null, to: 'Chargeback pending' } },
      }),
    ).toEqual({ changes: { suspensionReason: { from: null, to: REMOVED } } });
  });

  it('answers null for a row with nothing personal, so it is left alone', () => {
    expect(redactPersonalChanges({})).toBeNull();
    expect(
      redactPersonalChanges({ changes: { status: { from: 'active', to: 'suspended' } } }),
    ).toBeNull();
  });
});
