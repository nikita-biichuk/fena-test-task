import { z } from 'zod';
import { EMAIL_MAX_LENGTH } from '../catalog/customer';
import { COUNTRIES, CURRENCIES } from '../common/market';

/** Minutes a login link stays valid. The email and the login page both say it. */
export const LOGIN_LINK_TTL_MINUTES = 15;

/** Days a customer session lasts after its last use. */
export const SESSION_TTL_DAYS = 7;

/** Hours an admin session lasts after its last use: a staff laptop left open should not stay logged in for days. */
export const ADMIN_SESSION_TTL_HOURS = 12;

/** Hours after which an admin session ends however busy it is, so it never slides forever. */
export const ADMIN_SESSION_MAX_HOURS = 24;

/** Name of the session cookie. Its value is the raw session ID; only a hash of it is stored. */
export const SESSION_COOKIE_NAME = 'fena-test-task-session';

/** The two kinds of people who log in. Their sessions and login links never mix. */
export const AUTH_KINDS = ['customer', 'admin'] as const;

/** One kind of login: a customer or an admin. */
export type AuthKind = (typeof AUTH_KINDS)[number];

/** Path of the login verify page; the API writes it into login emails and the web app serves it. */
export const LOGIN_VERIFY_PATHS = {
  customer: '/login/verify',
  admin: '/admin/login/verify',
} as const satisfies Record<AuthKind, string>;

/** Why a login link was refused. Each has its own error code, so the page can explain it. */
export const LOGIN_LINK_ERROR_CODES = [
  'LOGIN_LINK_INVALID',
  'LOGIN_LINK_USED',
  'LOGIN_LINK_EXPIRED',
  'LOGIN_ACCOUNT_SUSPENDED',
] as const;

/** One reason a login link was refused. */
export type LoginLinkErrorCode = (typeof LOGIN_LINK_ERROR_CODES)[number];

/** True for a same origin path: one leading slash, no `//host` or `/\host`, no control chars. */
export function isSafeRedirectPath(path: string): boolean {
  return (
    path.length <= 300 &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !path.includes('\\') &&
    // eslint-disable-next-line no-control-regex
    !/[\u0000-\u001f\u007f]/.test(path)
  );
}

const redirectPath = z
  .string()
  .refine(isSafeRedirectPath, 'Must be a path inside this site, such as /account.');

/** Body of a request for a login link. `next` is where to go after login. */
export const loginLinkRequestSchema = z.object({
  email: z.string().trim().min(3).max(EMAIL_MAX_LENGTH).pipe(z.email()),
  next: redirectPath.optional(),
});

/** Type of a login link request. */
export type LoginLinkRequest = z.infer<typeof loginLinkRequestSchema>;

/** Answer to a login link request. Identical for known and unknown emails. */
export const loginLinkResponseSchema = z.object({ status: z.literal('accepted') });

/** Type of the login link answer. */
export type LoginLinkResponse = z.infer<typeof loginLinkResponseSchema>;

/** Body that trades a login token for a session. */
export const createSessionRequestSchema = z.object({
  token: z.string().trim().min(16).max(200),
});

/** Type of the create session request. */
export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;

/** The logged in customer, as the web app shows them. */
export const customerSessionUserSchema = z.object({
  kind: z.literal('customer'),
  id: z.string(),
  name: z.string(),
  email: z.email(),
  deliveryCountry: z.enum(COUNTRIES),
  orderCurrency: z.enum(CURRENCIES),
});

/** The logged in admin, as the web app shows them. */
export const adminSessionUserSchema = z.object({
  kind: z.literal('admin'),
  id: z.string(),
  name: z.string(),
  email: z.email(),
});

/** Whoever owns the current session: a customer or an admin. */
export const sessionUserSchema = z.discriminatedUnion('kind', [
  customerSessionUserSchema,
  adminSessionUserSchema,
]);

/** Type of the logged in customer. */
export type CustomerSessionUser = z.infer<typeof customerSessionUserSchema>;

/** Type of the logged in admin. */
export type AdminSessionUser = z.infer<typeof adminSessionUserSchema>;

/** Type of whoever owns the current session. */
export type SessionUser = z.infer<typeof sessionUserSchema>;

/** Answer of `GET /api/auth/me`: the session owner, or `null` for a visitor who is logged out. */
export const meResponseSchema = z.object({ user: sessionUserSchema.nullable() });

/** Type of the `me` answer. */
export type MeResponse = z.infer<typeof meResponseSchema>;
