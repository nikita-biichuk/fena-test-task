import type { CustomerLookupResponse } from '@fena-test-task/shared';

/** The account a guest looked up by email. */
export type Identity = CustomerLookupResponse & { email: string };
