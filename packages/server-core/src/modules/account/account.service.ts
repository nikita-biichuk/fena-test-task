import { Injectable } from '@nestjs/common';
import type { AccountProfile, Customer, UpdateAccountRequest } from '@fena-test-task/shared';
import type { Principal } from '../auth';
import { CustomersService } from '../customers';
import { NotFoundError } from '../../infrastructure/errors';
import { AccountDeletionService } from './account-deletion.service';
import { AccountEditService } from './account-edit.service';

/** The logged in customer's own account: read it, edit it, delete it. Always the session's customer. */
@Injectable()
export class AccountService {
  constructor(
    private readonly customers: CustomersService,
    private readonly edits: AccountEditService,
    private readonly deletion: AccountDeletionService,
  ) {}

  async get(principal: Principal): Promise<AccountProfile> {
    const customer = await this.customers.findById(principal.id);
    if (!customer) throw new NotFoundError('Not found.');
    return toProfile(customer);
  }

  /** Country and currency are locked by a pending order (409 `CUSTOMER_HAS_PENDING_ORDER`). */
  async update(principal: Principal, patch: UpdateAccountRequest): Promise<AccountProfile> {
    const { customer } = await this.edits.edit(principal.id, patch, {
      type: 'customer',
      id: principal.id,
    });
    return toProfile(customer);
  }

  /** The typed email must be the account's own. */
  async delete(principal: Principal, confirmEmail: string): Promise<void> {
    await this.deletion.delete(
      principal.id,
      { type: 'customer', id: principal.id },
      { confirmEmail },
    );
  }
}

function toProfile(
  customer: Pick<Customer, 'name' | 'email' | 'deliveryCountry' | 'orderCurrency'>,
): AccountProfile {
  return {
    name: customer.name,
    email: customer.email,
    deliveryCountry: customer.deliveryCountry,
    orderCurrency: customer.orderCurrency,
  };
}
