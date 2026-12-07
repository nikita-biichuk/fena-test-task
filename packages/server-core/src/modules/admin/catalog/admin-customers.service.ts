import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminCustomer,
  type AdminCustomerListQuery,
  type AdminCustomerListResponse,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { AccountDeletionService, AccountEditService } from '../../account';
import type { AuditActor } from '../../audit';
import { SessionService } from '../../auth';
import { CustomerLifecycleService, CustomersService, type CustomerRecord } from '../../customers';
import { TransactionRunner } from '../../../infrastructure/database';
import { NotFoundError, requireUuid } from '../../../infrastructure/errors';
import { CustomerOrdersService } from '../../orders';

/** The admin customer pages: reads the pending order flag and delegates edits, suspension and deletion. */
@Injectable()
export class AdminCustomersService {
  constructor(
    private readonly customers: CustomersService,
    private readonly lifecycle: CustomerLifecycleService,
    private readonly customerOrders: CustomerOrdersService,
    private readonly edits: AccountEditService,
    private readonly deletion: AccountDeletionService,
    private readonly sessions: SessionService,
    private readonly transactions: TransactionRunner,
  ) {}

  async list(query: AdminCustomerListQuery): Promise<AdminCustomerListResponse> {
    const { items, nextCursor, prevCursor } = await this.customers.listForAdmin(query);
    const pending = await this.customerOrders.customersWithPending(items.map((c) => c.id));
    return {
      items: items.map((customer) => toAdminCustomer(customer, pending.has(customer.id))),
      nextCursor,
      prevCursor,
    };
  }

  async get(id: string): Promise<AdminCustomer> {
    const customer = isUuid(id) ? await this.customers.findRecord(id) : null;
    if (!customer) throw new NotFoundError('Customer not found.');
    return toAdminCustomer(customer, await this.hasPendingOrder(id));
  }

  /** Country and currency are locked by a pending order; a deleted account is read only. */
  async update(
    id: string,
    patch: UpdateCustomerRequest,
    actor: AuditActor,
  ): Promise<AdminCustomer> {
    requireUuid(id, 'Customer not found.');
    const { customer, hasPendingOrder } = await this.edits.edit(id, patch, actor);
    return toAdminCustomer(customer, hasPendingOrder);
  }

  /** Ends every session of the customer in the same transaction. */
  async suspend(id: string, reason: string, actor: AuditActor): Promise<AdminCustomer> {
    requireUuid(id, 'Customer not found.');
    const customer = await this.transactions.run(async () => {
      const suspended = await this.lifecycle.suspend(id, reason, actor);
      await this.sessions.revokeAll({ kind: 'customer', id });
      return suspended;
    });
    return toAdminCustomer(customer, await this.hasPendingOrder(id));
  }

  async unsuspend(id: string, actor: AuditActor): Promise<AdminCustomer> {
    requireUuid(id, 'Customer not found.');
    const customer = await this.transactions.run(() => this.lifecycle.unsuspend(id, actor));
    return toAdminCustomer(customer, await this.hasPendingOrder(id));
  }

  private async hasPendingOrder(id: string): Promise<boolean> {
    return (await this.customerOrders.findPendingId(id)) !== null;
  }

  /** Anonymises the account; refused while an order waits for payment or a refund is open. */
  async delete(id: string, actor: AuditActor): Promise<AdminCustomer> {
    requireUuid(id, 'Customer not found.');
    return toAdminCustomer(await this.deletion.delete(id, actor), false);
  }
}

function toAdminCustomer(customer: CustomerRecord, hasPendingOrder: boolean): AdminCustomer {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    status: customer.status,
    suspensionReason: customer.suspensionReason,
    suspendedAt: customer.suspendedAt?.toISOString() ?? null,
    deliveryCountry: customer.deliveryCountry,
    orderCurrency: customer.orderCurrency,
    completedOrdersCount: customer.completedOrdersCount,
    abandonedOrdersCount: customer.abandonedOrdersCount,
    hasPendingOrder,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}
