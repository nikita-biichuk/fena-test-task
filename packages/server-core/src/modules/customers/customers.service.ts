import { Injectable } from '@nestjs/common';
import {
  normalizeEmail,
  type AdminCustomerListQuery,
  type Country,
  type Currency,
  type Customer,
  type ListPage,
} from '@fena-test-task/shared';
import { DatabaseService } from '../../infrastructure/database';
import { NotFoundError } from '../../infrastructure/errors';
import { toCustomer, toRecord, type CustomerRecord } from './customer-records';
import { CustomersRepository } from './customers.repository';

interface CustomerInput {
  name: string;
  email: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
}

/** Finds customers and takes the locks other modules need; a state change is `CustomerLifecycleService`. */
@Injectable()
export class CustomersService {
  constructor(
    private readonly repository: CustomersRepository,
    private readonly database: DatabaseService,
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

  /** Locks the customer so no order is placed and no one else edits it. */
  async lockForEdit(id: string): Promise<CustomerRecord> {
    this.assertInTransaction();
    const row = await this.repository.lockForUpdate(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toRecord(row);
  }

  /** Locks the customer for pricing, waiting out an admin edit. */
  async lockForOrder(id: string): Promise<Customer> {
    this.assertInTransaction();
    const row = await this.repository.lockForOrder(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toCustomer(row);
  }

  /**
   * Locks the customer like `lockForOrder` and answers it, or null when it is gone. A login that
   * opens a session holds this lock, which an admin's suspension or a deletion waits for.
   */
  async lockForLogin(id: string): Promise<CustomerRecord | null> {
    this.assertInTransaction();
    const row = await this.repository.lockForOrder(id);
    return row ? toRecord(row) : null;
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
