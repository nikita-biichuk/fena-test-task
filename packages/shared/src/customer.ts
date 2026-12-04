import { z } from 'zod';

/** Delivery countries orders support. */
export const COUNTRIES = ['GB', 'IE'] as const;

/** Order currencies. */
export const CURRENCIES = ['GBP', 'EUR'] as const;

/** Country code of a customer's delivery address. */
export type Country = (typeof COUNTRIES)[number];

/** Currency a customer pays in. */
export type Currency = (typeof CURRENCIES)[number];

/** A customer, as in the brief (coupons arrive in spec 4 as their own tables). */
export const customerSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  deliveryCountry: z.enum(COUNTRIES),
  orderCurrency: z.enum(CURRENCIES),
  completedOrdersCount: z.number().int().min(0),
  abandonedOrdersCount: z.number().int().min(0),
});

/** Type of a customer. */
export type Customer = z.infer<typeof customerSchema>;

/** Emails are stored, looked up and sent to trimmed and lower case. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
