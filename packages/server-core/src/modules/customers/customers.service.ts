import { Injectable } from '@nestjs/common';
import {
  normalizeEmail,
  type AdminCustomerListQuery,
  type AuditMetadata,
  type Country,
  type Currency,
  type Customer,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { DatabaseService, isUniqueViolation, TransactionRunner } from '../database';
import { ConflictError, NotFoundError } from '../errors';
import { CustomersRepository } from './customers.repository';
import type { CustomerRow } from './customers.schema';

/** Input to create or update a customer by email. */
export interface CustomerInput {
  name: string;
  email: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
}

/** A customer with the times the admin page shows. */
export interface CustomerRecord extends Customer {
  createdAt: Date;
  updatedAt: Date;
}

/** Customers as other modules see them. Other modules call this, never the table. */
@Injectable()
export class CustomersService {
  constructor(
    private readonly repository: CustomersRepository,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  /** Finds a customer by email, ignoring case and surrounding spaces. */
  async findByEmail(email: string): Promise<Customer | null> {
    const row = await this.repository.findByEmail(normalizeEmail(email));
    return row ? toCustomer(row) : null;
  }

  /** Finds several customers by email in one query. Unknown emails are left out. */
  async findManyByEmails(emails: readonly string[]): Promise<Customer[]> {
    return (await this.repository.findByEmails([...new Set(emails.map(normalizeEmail))])).map(
      toCustomer,
    );
  }

  /** Finds a customer by ID. */
  async findById(id: string): Promise<Customer | null> {
    const row = await this.repository.findById(id);
    return row ? toCustomer(row) : null;
  }

  /** Finds several customers by ID in one query, for lists. Unknown IDs are left out. */
  async findManyByIds(ids: readonly string[]): Promise<Customer[]> {
    return (await this.repository.findByIds([...new Set(ids)])).map(toCustomer);
  }

  /** Counts one more paid order for the customer. Call it in the transaction that marks the order paid. */
  recordCompletedOrder(id: string): Promise<void> {
    return this.repository.incrementCounter(id, 'completedOrdersCount');
  }

  /** Counts one more abandoned (expired) order. Call it in the transaction that expires the order. */
  recordAbandonedOrder(id: string): Promise<void> {
    return this.repository.incrementCounter(id, 'abandonedOrdersCount');
  }

  /** One page of customers for the admin page, and how many match in all. */
  async listForAdmin(
    query: AdminCustomerListQuery,
  ): Promise<{ customers: CustomerRecord[]; total: number }> {
    const { rows, total } = await this.repository.listForAdmin(query);
    return { customers: rows.map(toRecord), total };
  }

  /** One customer with the times the admin page shows, or null. */
  async findRecord(id: string): Promise<CustomerRecord | null> {
    const row = await this.repository.findById(id);
    return row ? toRecord(row) : null;
  }

  /**
   * Locks the customer row (`FOR UPDATE`) until the surrounding transaction ends, so no order can
   * be placed for the customer and no one else can edit it meanwhile. 404 if there is none. Only
   * call it inside `TransactionRunner.run`.
   */
  async lockForEdit(id: string): Promise<CustomerRecord> {
    this.assertInTransaction();
    const row = await this.repository.lockForUpdate(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toRecord(row);
  }

  /**
   * Takes the weak lock an order placement holds on its customer until it commits, and returns the
   * customer as stored now. It waits while an admin is editing the customer, so the order is priced
   * for the country and currency the customer really has. Only call it inside `TransactionRunner.run`.
   */
  async lockForOrder(id: string): Promise<Customer> {
    this.assertInTransaction();
    const row = await this.repository.lockForOrder(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toCustomer(row);
  }

  /**
   * An admin edits name, email, delivery country and currency. Call it inside the transaction that
   * already holds `lockForEdit` and has checked the rules that depend on other modules (a pending
   * order blocks a country or currency change). The change is audited with its before and after
   * values in the same transaction. An email another customer has is a 409.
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
    const changes: NonNullable<AuditMetadata['changes']> = {};
    for (const field of ['name', 'email', 'deliveryCountry', 'orderCurrency'] as const) {
      if (current[field] !== next[field])
        changes[field] = { from: current[field], to: next[field] };
    }
    if (Object.keys(changes).length === 0) return toRecord(current);

    let updated;
    try {
      updated = await this.repository.updateFields(id, next);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError('Another customer already has this email.', {
          code: 'CUSTOMER_EMAIL_TAKEN',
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

  /** Creates the customer, or updates name, country and currency of the one with this email. */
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
