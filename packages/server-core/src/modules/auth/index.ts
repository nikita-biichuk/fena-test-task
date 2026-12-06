/** Auth module: magic link login, sessions and guards. Import it to use the guards. */
export { AuthModule } from './auth.module';

/** Guard for customer endpoints: 401 without a session, 403 with an admin session. */
export { CustomerGuard } from './auth.guards';

/** Guard for admin endpoints: 401 without a session, 403 with a customer session. */
export { AdminGuard } from './auth.guards';

/** Guard that never refuses: sets the principal if a session exists, for guest friendly routes. */
export { OptionalSessionGuard } from './auth.guards';

/** Parameter decorator: the principal `OptionalSessionGuard` found, or `undefined`. */
export { OptionalPrincipal } from './auth.guards';

/** Parameter decorator: who the guard let in, as a `Principal`. */
export { CurrentPrincipal } from './auth.guards';

/** Who a session belongs to: a customer or an admin, by ID. */
export type { Principal } from './session/session.service';

/** The audit actor for a request an admin made. */
export { adminActor } from './admin-actor';

/** A fresh secret: 32 random URL safe bytes, for login tokens, session IDs and order tokens. */
export { generateSecret } from './domain/secrets';

/** SHA-256 of a secret as hex, the only form of a token that is stored. */
export { hashSecret } from './domain/secrets';

/** Returns a record that belongs to the logged in customer, else throws 404. */
export { assertOwnedBy } from './ownership';

/** Name of the session cookie. */
export { SESSION_COOKIE_NAME } from './session/session-cookie';

/** Opens, finds and ends sessions; the admin and account services end every session of a customer with it. */
export { SessionService } from './session/session.service';

/** Expires the session cookie in a response, for a route that ends the session (account deletion). */
export { clearSessionCookie } from './session/session-cookie';

/** The members of the Express response the session cookie helpers write to. */
export type { CookieResponse } from './session/session-cookie';

/** The auth data access without HTTP or guards, loaded by the api (through `AuthModule`) and the maintenance sweeper. */
export { AuthCoreModule } from './auth-core.module';

/** Deletes old sessions and login tokens in small batches. */
export { AuthMaintenanceService } from './auth-maintenance.service';

/** What an auth purge needs: the age in days and the batch limits. */
export type { AuthPurgeOptions } from './auth-maintenance.service';
