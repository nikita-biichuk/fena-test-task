import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminCustomer,
  type AdminCustomerErrorCode,
  type AdminCustomerListQuery,
  type AdminCustomerListResponse,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { CustomersService, type CustomerRecord } from '../../customers';
import { TransactionRunner } from '../../../infrastructure/database';
import { ConflictError, NotFoundError, requireUuid } from '../../../infrastructure/errors';
import { OrdersAdminService } from '../../orders';

/** Adds the pending order rule, which needs another module, to the audited customer write. */
@Injectable()
export class AdminCustomersService {
  constructor(
    private readonly customers: CustomersService,
    private readonly orders: OrdersAdminService,
    private readonly transactions: TransactionRunner,
  ) {}

  async list(query: AdminCustomerListQuery): Promise<AdminCustomerListResponse> {
    const { items, nextCursor, prevCursor } = await this.customers.listForAdmin(query);
    const pending = await this.orders.customersWithPendingOrder(items.map((c) => c.id));
    return {
      items: items.map((customer) => toAdminCustomer(customer, pending.has(customer.id))),
      nextCursor,
      prevCursor,
    };
  }

  async get(id: string): Promise<AdminCustomer> {
    const customer = isUuid(id) ? await this.customers.findRecord(id) : null;
    if (!customer) throw new NotFoundError('Customer not found.');
    return toAdminCustomer(customer, await this.orders.hasPendingOrder(id));
  }

  // The customer row lock makes an order being placed wait for this edit (and see the new country),
  // and this edit wait for an order being placed (it then sees it pending: 409, nothing changes).
  async update(
    id: string,
    patch: UpdateCustomerRequest,
    actor: AuditActor,
  ): Promise<AdminCustomer> {
    requireUuid(id, 'Customer not found.');
    return this.transactions.run(async () => {
      const current = await this.customers.lockForEdit(id);
      const regionChanges =
        (patch.deliveryCountry !== undefined &&
          patch.deliveryCountry !== current.deliveryCountry) ||
        (patch.orderCurrency !== undefined && patch.orderCurrency !== current.orderCurrency);
      const hasPending = await this.orders.hasPendingOrder(id);
      if (regionChanges && hasPending) {
        throw new ConflictError(
          'The delivery country and currency cannot change while the customer has a pending order. Wait until it is paid or expires.',
          { code: 'CUSTOMER_HAS_PENDING_ORDER' satisfies AdminCustomerErrorCode },
        );
      }
      const updated = await this.customers.updateByAdmin(id, patch, actor);
      return toAdminCustomer(updated, hasPending);
    });
  }
}

function toAdminCustomer(customer: CustomerRecord, hasPendingOrder: boolean): AdminCustomer {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    deliveryCountry: customer.deliveryCountry,
    orderCurrency: customer.orderCurrency,
    completedOrdersCount: customer.completedOrdersCount,
    abandonedOrdersCount: customer.abandonedOrdersCount,
    hasPendingOrder,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}
