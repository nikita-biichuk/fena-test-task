import { DELETED_EMAIL_DOMAIN } from '@fena-test-task/shared';

/** The address is unique per customer (the ID) and lower case, and its domain can never receive mail. */
export function deletedCustomerEmail(customerId: string): string {
  return `deleted-${customerId.toLowerCase()}@${DELETED_EMAIL_DOMAIN}`;
}
