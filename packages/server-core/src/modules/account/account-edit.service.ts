import { Injectable } from '@nestjs/common';
import type { UpdateCustomerRequest } from '@fena-test-task/shared';
import type { AuditActor } from '../audit';
import { CustomerLifecycleService, CustomersService, type CustomerRecord } from '../customers';
import { CustomerOrdersService } from '../orders';
import { TransactionRunner } from '../../infrastructure/database';
import { CustomerHasPendingOrderError } from './account.errors';

/** One edit rule for the admin and for the customer: the same lock, the same guard, the same audit. */
@Injectable()
export class AccountEditService {
  constructor(
    private readonly customers: CustomersService,
    private readonly lifecycle: CustomerLifecycleService,
    private readonly orders: CustomerOrdersService,
    private readonly transactions: TransactionRunner,
  ) {}

  // The customer row lock makes an order being placed wait for this edit (and see the new country),
  // and this edit wait for an order being placed (it then sees it pending: 409, nothing changes).
  async edit(
    customerId: string,
    patch: UpdateCustomerRequest,
    actor: AuditActor,
  ): Promise<{ customer: CustomerRecord; hasPendingOrder: boolean }> {
    return this.transactions.run(async () => {
      const current = await this.customers.lockForEdit(customerId);
      const regionChanges =
        (patch.deliveryCountry !== undefined &&
          patch.deliveryCountry !== current.deliveryCountry) ||
        (patch.orderCurrency !== undefined && patch.orderCurrency !== current.orderCurrency);
      const pendingOrderId = await this.orders.findPendingId(customerId);
      if (regionChanges && pendingOrderId) {
        throw new CustomerHasPendingOrderError(pendingOrderId, 'region', actor);
      }
      const customer = await this.lifecycle.applyEdit(customerId, patch, actor);
      return { customer, hasPendingOrder: pendingOrderId !== null };
    });
  }
}
