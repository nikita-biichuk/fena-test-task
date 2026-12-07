import { isApiError } from '@/shared/api';
import { SupportLink } from './support-link';

/** The support link beside a suspended account refusal, and nothing beside any other error. */
export function SuspendedSupportLink({ error }: { error: unknown }) {
  return isApiError(error, 'ACCOUNT_SUSPENDED') ? <SupportLink /> : null;
}
