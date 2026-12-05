import { redirect, type LoaderFunctionArgs } from 'react-router';
import type { QueryClient } from '@tanstack/react-query';
import { loginUrl, sessionQueries, type AuthKind } from '@/entities/session';

/** Route loader that sends a visitor to login, keeping the page they wanted as `next`. */
export function requireSession(queryClient: QueryClient, kind: AuthKind) {
  return async ({ request }: LoaderFunctionArgs): Promise<null> => {
    // An unreadable session (the API is down) goes to login too, which can show the real error.
    const me = await queryClient.fetchQuery(sessionQueries.me()).catch(() => null);
    if (me?.user?.kind === kind) return null;
    const url = new URL(request.url);
    throw redirect(loginUrl(kind, `${url.pathname}${url.search}`));
  };
}
