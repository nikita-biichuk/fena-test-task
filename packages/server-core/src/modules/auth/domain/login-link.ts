import type { AuthKind } from '@fena-test-task/shared';

/** The web page that trades a login token for a session, for each kind of login. */
export const VERIFY_PATHS: Record<AuthKind, string> = {
  customer: '/login/verify',
  admin: '/admin/login/verify',
};

/**
 * The link in a login email. The token sits in the URL fragment, which browsers never send to a
 * server, so it cannot reach web server logs or a `Referer` header. The page reads it and POSTs
 * it to the API, so a mail scanner that fetches the link cannot burn the token.
 */
export function buildLoginLink(
  webOrigin: string,
  kind: AuthKind,
  token: string,
  next?: string,
): string {
  const query = next ? `?next=${encodeURIComponent(next)}` : '';
  return `${webOrigin}${VERIFY_PATHS[kind]}${query}#token=${token}`;
}
