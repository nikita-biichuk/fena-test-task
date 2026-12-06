import { z } from 'zod';
import {
  CUSTOMER_STATE_ERROR_CODES,
  customerEditFields,
  customerEmailText,
} from '../catalog/customer';
import { COUNTRIES, CURRENCIES } from '../common/market';
import { orderSummarySchema } from '../orders/order';

/** Stable error codes of the customer's own account: the shared account rules and the typed email check. */
export const ACCOUNT_ERROR_CODES = [
  ...CUSTOMER_STATE_ERROR_CODES,
  'ACCOUNT_EMAIL_MISMATCH',
] as const;

/** One error code of the customer's own account. */
export type AccountErrorCode = (typeof ACCOUNT_ERROR_CODES)[number];

/** What the Settings page shows of the logged in customer. The email is read only. */
export const accountProfileSchema = z.object({
  name: z.string(),
  email: z.string(),
  deliveryCountry: z.enum(COUNTRIES),
  orderCurrency: z.enum(CURRENCIES),
});

/** Type of the account profile. */
export type AccountProfile = z.infer<typeof accountProfileSchema>;

/** Answer of reading or editing the account. */
export const accountResponseSchema = z.object({ account: accountProfileSchema });

/** Type of the account answer. */
export type AccountResponse = z.infer<typeof accountResponseSchema>;

/** Body of a self edit: name, delivery country and currency, any of them. The email never changes. */
export const updateAccountRequestSchema = z
  .strictObject({
    name: customerEditFields.name,
    deliveryCountry: customerEditFields.deliveryCountry,
    orderCurrency: customerEditFields.orderCurrency,
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

/** Type of the self edit body. */
export type UpdateAccountRequest = z.infer<typeof updateAccountRequestSchema>;

/** Body of a self deletion: the account's own email, typed as the confirmation. */
export const deleteAccountRequestSchema = z.strictObject({
  email: customerEmailText,
});

/** Type of the self deletion body. */
export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;

/** Orders shown on the Overview with their own list. */
export const OVERVIEW_LATEST_ORDERS = 5;

/** An order waiting for payment, with what a banner and its countdown need. */
export const overviewPendingOrderSchema = z.object({
  id: z.string(),
  number: z.string(),
  currency: z.enum(CURRENCIES),
  totalMinor: z.number().int().min(0),
  expiresAt: z.iso.datetime(),
});

/** Type of an order waiting for payment on the Overview. */
export type OverviewPendingOrder = z.infer<typeof overviewPendingOrderSchema>;

/** Money kept in one currency; currencies are never added together. */
export const currencyAmountSchema = z.object({
  currency: z.enum(CURRENCIES),
  amountMinor: z.number().int(),
});

/** Type of an amount in one currency. */
export type CurrencyAmount = z.infer<typeof currencyAmountSchema>;

/** Everything the Overview shows, for the logged in customer only. */
export const accountOverviewSchema = z.object({
  name: z.string(),
  /** Orders that were paid, refunded ones included. */
  paidOrdersCount: z.number().int().min(0),
  /** Paid minus refunded, one entry per currency the customer paid in. */
  spent: z.array(currencyAmountSchema),
  openRefundsCount: z.number().int().min(0),
  pendingOrders: z.array(overviewPendingOrderSchema),
  latestOrders: z.array(orderSummarySchema).max(OVERVIEW_LATEST_ORDERS),
  /** The server's clock, so the banner countdowns never trust the browser. */
  serverTime: z.iso.datetime(),
});

/** Type of the Overview answer. */
export type AccountOverview = z.infer<typeof accountOverviewSchema>;
