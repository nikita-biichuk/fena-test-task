import { isSafeRedirectPath } from '@fena-test-task/shared';
import { routePaths } from '@/shared/config';
import type { AuthKind } from '../model/types';

/** Anything else could send someone to another site. */
export function safeNext(next: string | null | undefined): string | undefined {
  return next && isSafeRedirectPath(next) ? next : undefined;
}

/** Where a login lands: `next` when allowed for this kind of user, else their own home. */
export function destinationAfterLogin(kind: AuthKind, next: string | null | undefined): string {
  const path = safeNext(next);
  const inAdminArea =
    path !== undefined && (path === routePaths.admin || path.startsWith('/admin/'));
  if (kind === 'admin') return path && inAdminArea ? path : routePaths.admin;
  return path && !inAdminArea ? path : routePaths.accountInfo;
}

export function loginPathFor(kind: AuthKind): string {
  return kind === 'admin' ? routePaths.adminLogin : routePaths.login;
}

export function loginUrl(kind: AuthKind, next?: string): string {
  const path = safeNext(next);
  return path ? `${loginPathFor(kind)}?next=${encodeURIComponent(path)}` : loginPathFor(kind);
}
