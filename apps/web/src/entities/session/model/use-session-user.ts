import { useQuery } from '@tanstack/react-query';
import { sessionQueries } from '../api/session-queries';
import type { SessionUser } from './types';

/**
 * Who is logged in. `status` says whether the answer is still loading, failed (the API could
 * not be reached), or known; `user` is `null` for a visitor.
 */
export function useSessionUser(): {
  status: 'loading' | 'error' | 'ready';
  user: SessionUser | null;
} {
  const query = useQuery(sessionQueries.me());
  if (query.isPending) return { status: 'loading', user: null };
  if (query.isError) return { status: 'error', user: null };
  return { status: 'ready', user: query.data.user };
}
