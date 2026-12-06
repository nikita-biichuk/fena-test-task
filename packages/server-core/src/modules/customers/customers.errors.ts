import {
  ACCOUNT_SUSPENDED_MESSAGE,
  type AdminCustomerErrorCode,
  type Customer,
  type OrderErrorCode,
} from '@fena-test-task/shared';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../infrastructure/errors';
import { orderingRefusal } from './domain/ordering';

/** 403 `ACCOUNT_SUSPENDED` with a neutral text: no reason, so it reveals nothing about the account. */
export class AccountSuspendedError extends ForbiddenError {
  constructor() {
    super(ACCOUNT_SUSPENDED_MESSAGE, {
      code: 'ACCOUNT_SUSPENDED' satisfies OrderErrorCode,
    });
  }
}

/** 409 for a change to an account that was already deleted (it is read only). */
export class CustomerDeletedError extends ConflictError {
  constructor() {
    super('This account was deleted and can no longer change.', {
      code: 'CUSTOMER_DELETED' satisfies AdminCustomerErrorCode,
    });
  }
}

/** Quoting, ordering and paying need an active account. */
export function assertCanOrder(customer: Pick<Customer, 'status'>): void {
  const refusal = orderingRefusal(customer.status);
  if (refusal === 'suspended') throw new AccountSuspendedError();
  if (refusal === 'deleted') throw new UnauthorizedError();
}
