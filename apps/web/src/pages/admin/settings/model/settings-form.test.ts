import { describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS } from '@fena-test-task/shared';
import { draftOf, readDraft } from './settings-form';

describe('readDraft', () => {
  it('reports no change for the stored values', () => {
    expect(readDraft(draftOf(SETTING_DEFAULTS), SETTING_DEFAULTS)).toEqual({
      ok: true,
      changes: {},
    });
  });

  it('sends only the settings that changed, and both VAT rates together', () => {
    const draft = { ...draftOf(SETTING_DEFAULTS), orderExpiryMinutes: '25', 'vatRates.IE': '12.5' };
    expect(readDraft(draft, SETTING_DEFAULTS)).toEqual({
      ok: true,
      changes: { orderExpiryMinutes: 25, vatRates: { GB: 20, IE: 12.5 } },
    });
  });

  it('checks every field against the shared bounds and names the field', () => {
    const draft = {
      ...draftOf(SETTING_DEFAULTS),
      orderExpiryMinutes: '61',
      'vatRates.GB': '101',
      emailFailureRate: '1.5',
      refundWindowDays: '',
    };
    const result = readDraft(draft, SETTING_DEFAULTS);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual([
      'emailFailureRate',
      'orderExpiryMinutes',
      'refundWindowDays',
      'vatRates.GB',
    ]);
    expect(result.errors.refundWindowDays).toBe('Enter a number.');
  });

  it('refuses a fraction where a whole number is needed, and a VAT rate with too many decimals', () => {
    const result = readDraft(
      { ...draftOf(SETTING_DEFAULTS), maxQuantityPerLine: '1.5', 'vatRates.IE': '12.345' },
      SETTING_DEFAULTS,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(['maxQuantityPerLine', 'vatRates.IE']);
  });

  it('sends a changed support address trimmed, and nothing when only the spacing differs', () => {
    expect(
      readDraft(
        { ...draftOf(SETTING_DEFAULTS), supportEmail: '  help@shop.example ' },
        SETTING_DEFAULTS,
      ),
    ).toEqual({ ok: true, changes: { supportEmail: 'help@shop.example' } });
    expect(
      readDraft(
        { ...draftOf(SETTING_DEFAULTS), supportEmail: ` ${SETTING_DEFAULTS.supportEmail} ` },
        SETTING_DEFAULTS,
      ),
    ).toEqual({ ok: true, changes: {} });
  });

  it('refuses a support address that is not an email and names the field', () => {
    for (const supportEmail of ['support', '', 'a b@shop.example']) {
      const result = readDraft({ ...draftOf(SETTING_DEFAULTS), supportEmail }, SETTING_DEFAULTS);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(Object.keys(result.errors)).toEqual(['supportEmail']);
    }
  });
});
