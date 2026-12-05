import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminCustomer,
  type AdminCustomerErrorCode,
  type AdminCustomerListQuery,
  type AdminCustomerListResponse,
  type UpdateCustomerRequest,
  pageOf,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { CustomersService, type CustomerRecord } from '../../customers';
import { TransactionRunner } from '../../../infrastructure/database';
import { ConflictError, NotFoundError, requireUuid } from '../../../infrastructure/errors';
import { OrdersAdminService } from '../../orders';

/**
 * The admin's view of customers and the edit. The write goes through `CustomersService` (which
 * audits it); this service only adds the rule that needs another module: country and currency
 * cannot change while the customer has a pending order.
 */
@Injectable()
export class AdminCustomersService {
  constructor(
    private readonly customers: CustomersService,
    private readonly orders: OrdersAdminService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** One page of customers, each with whether it has a pending order. */
  async list(query: AdminCustomerListQuery): Promise<AdminCustomerListResponse> {
    const { customers, total } = await this.customers.listForAdmin(query);
    const pending = await this.orders.customersWithPendingOrder(customers.map((c) => c.id));
    return {
      customers: customers.map((customer) => toAdminCustomer(customer, pending.has(customer.id))),
      ...pageOf(query, total),
    };
  }

  /** One customer. 404 when there is none. */
  async get(id: string): Promise<AdminCustomer> {
    const customer = isUuid(id) ? await this.customers.findRecord(id) : null;
    if (!customer) throw new NotFoundError('Customer not found.');
    return toAdminCustomer(customer, await this.orders.hasPendingOrder(id));
  }

  /**
   * Edits a customer in one transaction that holds the customer's row lock: placing an order for
   * this customer waits for it and sees the new country and currency, and this edit waits for an
   * order being placed and then sees it pending. A country or currency change with a pending order
   * is a 409 (`CUSTOMER_HAS_PENDING_ORDER`) and nothing changes.
   */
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
