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
