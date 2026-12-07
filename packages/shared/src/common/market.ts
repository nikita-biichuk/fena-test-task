import { z } from 'zod';

/** Delivery countries orders support. */
export const COUNTRIES = ['GB', 'IE'] as const;

/** The country names an email or a page spells out. */
export const COUNTRY_NAMES: Record<Country, string> = { GB: 'United Kingdom', IE: 'Ireland' };

/** Order currencies. */
export const CURRENCIES = ['GBP', 'EUR'] as const;

/** Country code of a customer's delivery address. */
export type Country = (typeof COUNTRIES)[number];

/** Currency a customer pays in. */
export type Currency = (typeof CURRENCIES)[number];

/** Prices in minor units, excluding VAT. A missing price means not sold in that currency. */
export const priceListSchema = z.object({
  gbpMinor: z.number().int().min(0).optional(),
  eurMinor: z.number().int().min(0).optional(),
});

/** Type of a price list. */
export type PriceList = z.infer<typeof priceListSchema>;
