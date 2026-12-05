import { LOGIN_VERIFY_PATHS, type AuthKind } from '@fena-test-task/shared';

const VERIFY_PATHS: Record<AuthKind, string> = LOGIN_VERIFY_PATHS;

/**
 * The token sits in the URL fragment, which browsers never send to a server, so it cannot reach web
 * server logs or a `Referer` header. The page POSTs it, so a mail scanner that fetches the link
 * cannot burn the token.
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
