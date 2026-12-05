import type { CustomerLookupResponse } from '@fena-test-task/shared';

export type Identity = CustomerLookupResponse & { email: string };
