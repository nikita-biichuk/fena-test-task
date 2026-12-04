import { isSafeRedirectPath } from '@fena-test-task/shared';
import { routePaths } from '@/shared/config';
import type { AuthKind } from '../model/types';

/** The `next` of a URL if it is a path inside this site, else nothing. Anything else could send someone to another site. */
export function safeNext(next: string | null | undefined): string | undefined {
  return next && isSafeRedirectPath(next) ? next : undefined;
}

/**
 * Where to go after login. A customer lands on `next` unless it is in the admin area, an admin
 * only on a path under `/admin`; otherwise each lands on their own home.
 */
export function destinationAfterLogin(kind: AuthKind, next: string | null | undefined): string {
  const path = safeNext(next);
  const inAdminArea =
    path !== undefined && (path === routePaths.admin || path.startsWith('/admin/'));
  if (kind === 'admin') return path && inAdminArea ? path : routePaths.admin;
  return path && !inAdminArea ? path : routePaths.accountInfo;
}

/** The login page of a kind of login. */
export function loginPathFor(kind: AuthKind): string {
  return kind === 'admin' ? routePaths.adminLogin : routePaths.login;
}

/** The login page of a kind, with the page to come back to after login. */
export function loginUrl(kind: AuthKind, next?: string): string {
  const path = safeNext(next);
  return path ? `${loginPathFor(kind)}?next=${encodeURIComponent(path)}` : loginPathFor(kind);
}
