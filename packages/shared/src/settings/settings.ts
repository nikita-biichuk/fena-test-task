import { z } from 'zod';
import { EMAIL_MAX_LENGTH } from '../catalog/customer';

// Two decimals at most: the order column is numeric(5,2), so a priced rate must fit it.
const vatPercent = z
  .number()
  .min(0)
  .max(100)
  .refine((rate) => Math.abs(rate * 100 - Math.round(rate * 100)) < 1e-6, {
    message: 'Use at most two decimals.',
  });

/** Zod schema of every runtime setting, with its bounds. The only place bounds are written. */
export const settingSchemas = {
  orderExpiryMinutes: z.number().int().min(1).max(60),
  refundWindowDays: z.number().int().min(1).max(365),
  vatRates: z.strictObject({ GB: vatPercent, IE: vatPercent }),
  maxQuantityPerLine: z.number().int().min(1).max(999),
  emailFailureRate: z.number().min(0).max(1),
  // `z.email()` allows no whitespace, so the value is safe in a `mailto:` link and a `Reply-To` header.
  supportEmail: z.string().trim().max(EMAIL_MAX_LENGTH).pipe(z.email()),
} as const;

/** Name of a runtime setting. */
export type SettingKey = keyof typeof settingSchemas;

/** Every setting key, in display order. */
export const SETTING_KEYS = Object.keys(settingSchemas) as SettingKey[];

/** Type of one setting's value. */
export type SettingValue<K extends SettingKey> = z.infer<(typeof settingSchemas)[K]>;

/** Type of all settings together. */
export type Settings = { [K in SettingKey]: SettingValue<K> };

/** Defaults the seed inserts when a setting is missing. */
export const SETTING_DEFAULTS: Settings = {
  orderExpiryMinutes: 10,
  refundWindowDays: 30,
  vatRates: { GB: 20, IE: 23 },
  maxQuantityPerLine: 99,
  emailFailureRate: 0,
  supportEmail: 'support@fena-test-task.example',
};

/** Type guard for a setting key received from outside. */
export function isSettingKey(value: string): value is SettingKey {
  return (SETTING_KEYS as string[]).includes(value);
}

/** When a setting change takes effect: `frozen` is copied onto orders, `live` when read. */
export const SETTING_APPLIES = ['frozen', 'live'] as const;

/** One timing of a setting change. */
export type SettingApplies = (typeof SETTING_APPLIES)[number];

/** What the admin settings page says about each setting; the bounds come from `settingSchemas`. */
export const SETTING_META: Record<
  SettingKey,
  { label: string; description: string; applies: SettingApplies }
> = {
  orderExpiryMinutes: {
    label: 'Order expiry',
    description: 'How long a customer has to pay a new order before it expires.',
    applies: 'frozen',
  },
  refundWindowDays: {
    label: 'Refund window',
    description: 'How many days after payment a customer may ask for a refund.',
    applies: 'live',
  },
  vatRates: {
    label: 'VAT rates',
    description: 'The VAT rate charged for each delivery country.',
    applies: 'frozen',
  },
  maxQuantityPerLine: {
    label: 'Maximum quantity per line',
    description: 'The most units of one product a customer may order at once.',
    applies: 'live',
  },
  emailFailureRate: {
    label: 'Email failure rate (simulation)',
    description: 'The share of email sends that fail on purpose, from 0 (never) to 1 (always).',
    applies: 'live',
  },
  supportEmail: {
    label: 'Support email',
    description:
      'The address people are told to write to: linked from the shop footer, the error pages and the suspended account messages, shown in every email, and the Reply-To of every email.',
    applies: 'live',
  },
};

/** The inclusive bounds of a numeric setting field, read from its zod schema once. */
export interface SettingBounds {
  min: number;
  max: number;
  integer: boolean;
}

/** Bounds keyed by the edited field (a setting key, `vatRates.GB` or `vatRates.IE`). */
export const SETTING_BOUNDS: Record<
  Exclude<SettingKey, 'vatRates' | 'supportEmail'> | 'vatRates.GB' | 'vatRates.IE',
  SettingBounds
> = {
  orderExpiryMinutes: boundsOf(settingSchemas.orderExpiryMinutes),
  refundWindowDays: boundsOf(settingSchemas.refundWindowDays),
  'vatRates.GB': boundsOf(settingSchemas.vatRates.shape.GB),
  'vatRates.IE': boundsOf(settingSchemas.vatRates.shape.IE),
  maxQuantityPerLine: boundsOf(settingSchemas.maxQuantityPerLine),
  emailFailureRate: boundsOf(settingSchemas.emailFailureRate),
};

function boundsOf(schema: {
  minValue: number | null;
  maxValue: number | null;
  isInt: boolean;
}): SettingBounds {
  return { min: schema.minValue ?? 0, max: schema.maxValue ?? 0, integer: schema.isInt };
}

/** Body of the admin settings change: any subset of settings, each checked by its own schema. */
export const updateSettingsRequestSchema = z
  .strictObject(settingSchemas)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one setting.');

/** Type of the admin settings change body. */
export type UpdateSettingsRequest = z.infer<typeof updateSettingsRequestSchema>;

/** One setting as the admin page shows it, with who last changed it. */
export const adminSettingEntrySchema = z.object({
  key: z.string(),
  updatedAt: z.iso.datetime().nullable(),
  updatedBy: z.string().nullable(),
});

/** Type of one admin setting entry. */
export type AdminSettingEntry = z.infer<typeof adminSettingEntrySchema>;

/** Answer of the admin settings read and change: every value, and when each was last changed. */
export const adminSettingsResponseSchema = z.object({
  settings: z.object(settingSchemas),
  entries: z.array(adminSettingEntrySchema),
});

/** Type of the admin settings answer. */
export type AdminSettingsResponse = z.infer<typeof adminSettingsResponseSchema>;

/** The settings the storefront may read without logging in; never add one that is not meant for everyone. */
export const publicConfigSchema = z.object({
  supportEmail: settingSchemas.supportEmail,
  orderExpiryMinutes: settingSchemas.orderExpiryMinutes,
});

/** Type of the public configuration answer (`GET /config`). */
export type PublicConfig = z.infer<typeof publicConfigSchema>;
