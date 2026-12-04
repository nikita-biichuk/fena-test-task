import { redirect, type LoaderFunctionArgs } from 'react-router';
import type { QueryClient } from '@tanstack/react-query';
import { loginUrl, sessionQueries, type AuthKind } from '@/entities/session';

/**
 * Route loader that lets a request through only for a logged in person of this kind, and sends
 * everyone else to the matching login page with the page they wanted as `next`. If the session
 * cannot be read (the API is down) they are sent to login too, which can show the real error.
 * The API still checks the session on every request: this only spares a pointless page.
 */
export function requireSession(queryClient: QueryClient, kind: AuthKind) {
  return async ({ request }: LoaderFunctionArgs): Promise<null> => {
    const me = await queryClient.fetchQuery(sessionQueries.me()).catch(() => null);
    if (me?.user?.kind === kind) return null;
    const url = new URL(request.url);
    throw redirect(loginUrl(kind, `${url.pathname}${url.search}`));
  };
}
