import { z } from 'zod';
import { COUNTRIES, CURRENCIES } from '../common/market';

/** Where an account stands: it can order, it is blocked from ordering and login, or it was anonymised. */
export const CUSTOMER_STATUSES = ['active', 'suspended', 'deleted'] as const;

/** One account status. */
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

/** The name every anonymised account shows, in admin lists, emails and orders. */
export const DELETED_CUSTOMER_NAME = 'Deleted customer';

/** The domain of the placeholder email of a deleted account; `.invalid` is reserved, so it never receives mail. */
export const DELETED_EMAIL_DOMAIN = 'deleted.invalid';

/** The address is unique per customer (the ID) and lower case, and its domain can never receive mail. */
export function deletedCustomerEmail(customerId: string): string {
  return `deleted-${customerId.toLowerCase()}@${DELETED_EMAIL_DOMAIN}`;
}

/** Whether an address is the placeholder of a deleted account, so nothing is sent to it. */
export function isDeletedCustomerEmail(email: string): boolean {
  return email.endsWith(`@${DELETED_EMAIL_DOMAIN}`);
}

/** What replaces free text that may name a person once their account is deleted. */
export const DELETED_ACCOUNT_TEXT_REMOVED = '[removed after the account was deleted]';

/** The neutral text of 403 `ACCOUNT_SUSPENDED` (quote, order and pay), with no reason and no address in it; the web adds the support link. */
export const ACCOUNT_SUSPENDED_MESSAGE = "This account can't place orders.";

/** What the login verify page says when the link belongs to a suspended account. */
export const LOGIN_SUSPENDED_MESSAGE = 'This account is suspended.';

/** Stable error codes of the account rules that the admin screens and the customer's own account share. */
export const CUSTOMER_STATE_ERROR_CODES = [
  'CUSTOMER_HAS_PENDING_ORDER',
  'CUSTOMER_HAS_OPEN_REFUND',
  'CUSTOMER_DELETED',
  'CUSTOMER_ALREADY_SUSPENDED',
  'CUSTOMER_NOT_SUSPENDED',
] as const;

/** The longest email address any contract or form accepts (the RFC 5321 path limit). */
export const EMAIL_MAX_LENGTH = 254;

/** An email typed by a person, trimmed and length checked; the edit fields add the format check. */
export const customerEmailText = z.string().trim().min(3).max(EMAIL_MAX_LENGTH);

/** The longest customer name an edit accepts. */
export const CUSTOMER_NAME_MAX_LENGTH = 120;

/** The fields of a customer an edit may change, one rule for the admin edit and the owner's own. */
export const customerEditFields = {
  name: z.string().trim().min(1).max(CUSTOMER_NAME_MAX_LENGTH),
  email: customerEmailText.pipe(z.email()),
  deliveryCountry: z.enum(COUNTRIES),
  orderCurrency: z.enum(CURRENCIES),
};

/** A customer with their region, status and order counts. */
export const customerSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  status: z.enum(CUSTOMER_STATUSES),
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
