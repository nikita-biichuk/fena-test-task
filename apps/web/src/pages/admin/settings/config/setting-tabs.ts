import { MailIcon, PackageIcon, ReceiptTextIcon, Undo2Icon, type LucideIcon } from 'lucide-react';
import type { SettingApplies, SettingKey } from '@fena-test-task/shared';
import type { NumericSettingField, SettingField } from '../model/settings-form';

/** The label of each setting's field. */
export const FIELD_LABELS: Record<SettingField, string> = {
  orderExpiryMinutes: 'Minutes to pay',
  'vatRates.GB': 'United Kingdom VAT',
  'vatRates.IE': 'Ireland VAT',
  refundWindowDays: 'Days after payment',
  maxQuantityPerLine: 'Units per line',
  emailFailureRate: 'Failure rate',
  supportEmail: 'Support email address',
};

/** The unit or range shown beside each setting's field. */
export const FIELD_UNITS: Record<NumericSettingField, string> = {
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
  live: 'Read every time it is needed, so a change takes effect within seconds on every server, with no restart. A page already open in a browser can take up to a minute to show it.',
};

/** One tab of the settings page: what it holds and how it is shown. */
export interface SettingTab {
  id: string;
  label: string;
  icon: LucideIcon;
  note: string;
  keys: readonly SettingKey[];
}

/** The settings each tab holds, in the order the tabs show. */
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
    note: 'Where people are told to write for help, and a test switch for the email sending.',
    keys: ['supportEmail', 'emailFailureRate'],
  },
] as const satisfies readonly SettingTab[];

/** The id of one settings tab. */
export type SettingTabId = (typeof SETTING_TABS)[number]['id'];

/** The tab open when the address names none. */
export const DEFAULT_TAB: SettingTabId = 'orders';
