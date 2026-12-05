import { Injectable } from '@nestjs/common';
import {
  normalizeEmail,
  type AdminCustomerErrorCode,
  type AdminCustomerListQuery,
  type Country,
  type Currency,
  type Customer,
  type ListPage,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { AuditService, changesBetween, type AuditActor } from '../audit';
import {
  DatabaseService,
  isUniqueViolation,
  TransactionRunner,
} from '../../infrastructure/database';
import { ConflictError, NotFoundError } from '../../infrastructure/errors';
import { CustomersRepository } from './customers.repository';
import type { CustomerRow } from './customers.schema';

interface CustomerInput {
  name: string;
  email: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
}

export interface CustomerRecord extends Customer {
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly repository: CustomersRepository,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  async findByEmail(email: string): Promise<Customer | null> {
    const row = await this.repository.findByEmail(normalizeEmail(email));
    return row ? toCustomer(row) : null;
  }

  async findManyByEmails(emails: readonly string[]): Promise<Customer[]> {
    return (await this.repository.findByEmails([...new Set(emails.map(normalizeEmail))])).map(
      toCustomer,
    );
  }

  async findById(id: string): Promise<Customer | null> {
    const row = await this.repository.findById(id);
    return row ? toCustomer(row) : null;
  }

  async findManyByIds(ids: readonly string[]): Promise<Customer[]> {
    return (await this.repository.findByIds([...new Set(ids)])).map(toCustomer);
  }

  /** Call it in the transaction that marks the order paid. */
  recordCompletedOrder(id: string): Promise<void> {
    return this.repository.incrementCounter(id, 'completedOrdersCount');
  }

  /** Call it in the transaction that expires the order. */
  recordAbandonedOrder(id: string): Promise<void> {
    return this.repository.incrementCounter(id, 'abandonedOrdersCount');
  }

  async listForAdmin(query: AdminCustomerListQuery): Promise<ListPage<CustomerRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  async findRecord(id: string): Promise<CustomerRecord | null> {
    const row = await this.repository.findById(id);
    return row ? toRecord(row) : null;
  }

  /**
   * No order can be placed for the customer and no one else can edit it meanwhile. Only call it
   * inside `TransactionRunner.run`.
   */
  async lockForEdit(id: string): Promise<CustomerRecord> {
    this.assertInTransaction();
    const row = await this.repository.lockForUpdate(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toRecord(row);
  }

  /**
   * Waits while an admin is editing the customer, so the order is priced for the country and
   * currency the customer really has. Only call it inside `TransactionRunner.run`.
   */
  async lockForOrder(id: string): Promise<Customer> {
    this.assertInTransaction();
    const row = await this.repository.lockForOrder(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toCustomer(row);
  }

  /**
   * Call it inside the transaction that holds `lockForEdit` and has checked the rules that depend
   * on other modules (a pending order blocks a country or currency change). An email another
   * customer has is a 409.
   */
  async updateByAdmin(
    id: string,
    patch: UpdateCustomerRequest,
    actor: AuditActor,
  ): Promise<CustomerRecord> {
    this.assertInTransaction();
    const current = await this.repository.lockForUpdate(id);
    if (!current) throw new NotFoundError('Customer not found.');

    const next = {
      name: patch.name ?? current.name,
      email: patch.email !== undefined ? normalizeEmail(patch.email) : current.email,
      deliveryCountry: patch.deliveryCountry ?? current.deliveryCountry,
      orderCurrency: patch.orderCurrency ?? current.orderCurrency,
    };
    const changes = changesBetween(current, next, [
      'name',
      'email',
      'deliveryCountry',
      'orderCurrency',
    ]);
    if (Object.keys(changes).length === 0) return toRecord(current);

    let updated;
    try {
      updated = await this.repository.updateFields(id, next);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError('Another customer already has this email.', {
          code: 'CUSTOMER_EMAIL_TAKEN' satisfies AdminCustomerErrorCode,
        });
      }
      throw error;
    }
    if (!updated) throw new NotFoundError('Customer not found.');
    await this.audit.record({
      action: 'customer.updated',
      actor,
      target: { type: 'customer', id },
      metadata: { changes },
    });
    return toRecord(updated);
  }

  private assertInTransaction(): void {
    if (!this.database.inTransaction) {
      throw new Error('A customer can only be locked or edited inside a transaction.');
    }
  }

  async upsertByEmail(input: CustomerInput): Promise<Customer> {
    const row = await this.repository.upsertByEmail({
      ...input,
      email: normalizeEmail(input.email),
    });
    return toCustomer(row);
  }
}

function toRecord(row: CustomerRow): CustomerRecord {
  return { ...toCustomer(row), createdAt: row.createdAt, updatedAt: row.updatedAt };
}

function toCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    deliveryCountry: row.deliveryCountry as Country,
    orderCurrency: row.orderCurrency as Currency,
    completedOrdersCount: row.completedOrdersCount,
    abandonedOrdersCount: row.abandonedOrdersCount,
  };
}
