import { SnowflakeIcon, ZapIcon } from 'lucide-react';
import { SETTING_KEYS, SETTING_META } from '@fena-test-task/shared';
import type { SettingField } from '../model/settings-form';

/** The label of each input. */
export const FIELD_LABELS: Record<SettingField, string> = {
  orderExpiryMinutes: 'Minutes to pay',
  'vatRates.GB': 'United Kingdom VAT',
  'vatRates.IE': 'Ireland VAT',
  refundWindowDays: 'Days after payment',
  maxQuantityPerLine: 'Units per line',
  emailFailureRate: 'Failure rate',
};

/** The unit shown beside each input. */
export const FIELD_UNITS: Record<SettingField, string> = {
  orderExpiryMinutes: 'minutes',
  'vatRates.GB': '%',
  'vatRates.IE': '%',
  refundWindowDays: 'days',
  maxQuantityPerLine: 'units',
  emailFailureRate: '0 to 1',
};

/** The two cards: settings copied onto each order, and settings read every time. */
export const SETTING_GROUPS = [
  {
    applies: 'frozen',
    icon: SnowflakeIcon,
    title: 'Copied onto each order',
    note: 'Applies to new orders only. An order keeps the expiry time and VAT rate it was placed with, so a receipt and a refund always match what was charged.',
    keys: SETTING_KEYS.filter((key) => SETTING_META[key].applies === 'frozen'),
  },
  {
    applies: 'live',
    icon: ZapIcon,
    title: 'Applies right away',
    note: 'Read every time it is needed, so the change takes effect within seconds on every server, with no restart.',
    keys: SETTING_KEYS.filter((key) => SETTING_META[key].applies === 'live'),
  },
] as const;

/** One of the two setting cards. */
export type SettingGroup = (typeof SETTING_GROUPS)[number];
