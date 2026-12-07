import { describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS } from '@fena-test-task/shared';
import { draftOf } from './settings-form';
import { tabFromParam, tabOfField, tabsWithChanges, tabsWithErrors } from './setting-tabs';

const stored = draftOf(SETTING_DEFAULTS);

describe('setting tabs', () => {
  it('opens the tab named in the URL and the first one for anything else', () => {
    expect(tabFromParam('tax')).toBe('tax');
    expect(tabFromParam('nonsense')).toBe('orders');
    expect(tabFromParam(null)).toBe('orders');
  });

  it('puts both VAT rates on the tax tab', () => {
    expect(tabOfField('vatRates.GB')).toBe('tax');
    expect(tabOfField('vatRates.IE')).toBe('tax');
    expect(tabOfField('maxQuantityPerLine')).toBe('orders');
    expect(tabOfField('emailFailureRate')).toBe('email');
    expect(tabOfField('supportEmail')).toBe('email');
  });

  it('marks only the tabs that differ from what is stored, in tab order', () => {
    expect(tabsWithChanges(stored, stored)).toEqual([]);
    const draft = { ...stored, refundWindowDays: '7', 'vatRates.IE': '12.5' };
    expect(tabsWithChanges(draft, stored)).toEqual(['tax', 'refunds']);
  });

  it('does not mark a tab for the same number written another way, and marks a blank one', () => {
    expect(tabsWithChanges({ ...stored, 'vatRates.GB': '20.0' }, stored)).toEqual([]);
    expect(tabsWithChanges({ ...stored, orderExpiryMinutes: '' }, stored)).toEqual(['orders']);
  });

  it('marks the email tab for a changed support address, not for extra spacing', () => {
    expect(tabsWithChanges({ ...stored, supportEmail: 'help@shop.example' }, stored)).toEqual([
      'email',
    ]);
    expect(
      tabsWithChanges({ ...stored, supportEmail: ` ${stored.supportEmail} ` }, stored),
    ).toEqual([]);
  });

  it('finds the tabs with a field error', () => {
    expect(tabsWithErrors({ emailFailureRate: 'Too big', 'vatRates.GB': 'Too big' })).toEqual([
      'tax',
      'email',
    ]);
    expect(tabsWithErrors({})).toEqual([]);
  });
});
