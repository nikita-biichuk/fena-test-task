import { z } from 'zod';

// Two decimals at most: the order column is numeric(5,2), so the rate that priced an order must fit it.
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
};

/** Type guard for a setting key received from outside. */
export function isSettingKey(value: string): value is SettingKey {
  return (SETTING_KEYS as string[]).includes(value);
}

/** When a changed setting takes effect: `frozen` is copied onto each order when it is placed, `live` applies the next time it is checked. */
export const SETTING_APPLIES = ['frozen', 'live'] as const;

/** One timing of a setting change. */
export type SettingApplies = (typeof SETTING_APPLIES)[number];

/** What the admin settings page says about each setting. The bounds themselves come from `settingSchemas`. */
export const SETTING_META: Record<
  SettingKey,
  { label: string; description: string; applies: SettingApplies; unit: string }
> = {
  orderExpiryMinutes: {
    label: 'Order expiry',
    description: 'How long a customer has to pay a new order before it expires.',
    applies: 'frozen',
    unit: 'minutes',
  },
  refundWindowDays: {
    label: 'Refund window',
    description: 'How many days after payment a customer may ask for a refund.',
    applies: 'live',
    unit: 'days',
  },
  vatRates: {
    label: 'VAT rates',
    description: 'The VAT rate charged for each delivery country.',
    applies: 'frozen',
    unit: '%',
  },
  maxQuantityPerLine: {
    label: 'Maximum quantity per line',
    description: 'The most units of one product a customer may order at once.',
    applies: 'live',
    unit: 'units',
  },
  emailFailureRate: {
    label: 'Email failure rate (simulation)',
    description: 'The share of email sends that fail on purpose, from 0 (never) to 1 (always).',
    applies: 'live',
    unit: 'ratio',
  },
};

/** The inclusive bounds of a numeric setting field, read from its zod schema so they are written once. */
export interface SettingBounds {
  min: number;
  max: number;
  integer: boolean;
}

/**
 * The bounds of every number the settings page edits, keyed by the field it edits: a plain
 * setting key, or `vatRates.GB` and `vatRates.IE`. Read from `settingSchemas`, never repeated.
 */
export const SETTING_BOUNDS: Record<string, SettingBounds> = {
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

/** Body of the admin settings change: any subset of the settings, each checked by its own schema. */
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
  settings: z.object({
    orderExpiryMinutes: settingSchemas.orderExpiryMinutes,
    refundWindowDays: settingSchemas.refundWindowDays,
    vatRates: settingSchemas.vatRates,
    maxQuantityPerLine: settingSchemas.maxQuantityPerLine,
    emailFailureRate: settingSchemas.emailFailureRate,
  }),
  entries: z.array(adminSettingEntrySchema),
});

/** Type of the admin settings answer. */
export type AdminSettingsResponse = z.infer<typeof adminSettingsResponseSchema>;
