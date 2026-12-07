import { useQuery } from '@tanstack/react-query';
import { supportQueries } from './support-queries';

/** Minutes a placed order waits for payment, from the public configuration; undefined until known. */
export function usePayWindowMinutes(): number | undefined {
  return useQuery(supportQueries.contact()).data?.orderExpiryMinutes;
}
