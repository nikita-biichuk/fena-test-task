import { MailIcon, PackageIcon, ReceiptTextIcon, Undo2Icon, type LucideIcon } from 'lucide-react';
import type { SettingApplies, SettingKey } from '@fena-test-task/shared';
import type { SettingField } from '../model/settings-form';

export const FIELD_LABELS: Record<SettingField, string> = {
  orderExpiryMinutes: 'Minutes to pay',
  'vatRates.GB': 'United Kingdom VAT',
  'vatRates.IE': 'Ireland VAT',
  refundWindowDays: 'Days after payment',
  maxQuantityPerLine: 'Units per line',
  emailFailureRate: 'Failure rate',
};

export const FIELD_UNITS: Record<SettingField, string> = {
  orderExpiryMinutes: 'minutes',
  'vatRates.GB': '%',
  'vatRates.IE': '%',
  refundWindowDays: 'days',
  maxQuantityPerLine: 'units',
  emailFailureRate: '0 to 1',
};

/** Said under each setting: whether a change reaches orders already placed. */
export const APPLIES_NOTES: Record<SettingApplies, string> = {
  frozen:
    'Applies to new orders only. An order keeps the value it was placed with, so a receipt and a refund always match what was charged.',
  live: 'Read every time it is needed, so a change takes effect within seconds on every server, with no restart.',
};

export interface SettingTab {
  id: string;
  label: string;
  icon: LucideIcon;
  note: string;
  keys: readonly SettingKey[];
}

export const SETTING_TABS = [
  {
    id: 'orders',
    label: 'Orders',
    icon: PackageIcon,
    note: 'How long a customer has to pay, and how much one order line may hold.',
    keys: ['orderExpiryMinutes', 'maxQuantityPerLine'],
  },
  {
    id: 'tax',
    label: 'Tax',
    icon: ReceiptTextIcon,
    note: 'The VAT each delivery country is charged.',
    keys: ['vatRates'],
  },
  {
    id: 'refunds',
    label: 'Refunds',
    icon: Undo2Icon,
    note: 'How long after payment a customer may ask for a refund.',
    keys: ['refundWindowDays'],
  },
  {
    id: 'email',
    label: 'Email',
    icon: MailIcon,
    note: 'A test switch for the email sending, not a shop rule.',
    keys: ['emailFailureRate'],
  },
] as const satisfies readonly SettingTab[];

export type SettingTabId = (typeof SETTING_TABS)[number]['id'];

export const DEFAULT_TAB: SettingTabId = 'orders';
