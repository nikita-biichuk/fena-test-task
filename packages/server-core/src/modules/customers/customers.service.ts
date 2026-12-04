import { Injectable } from '@nestjs/common';
import { normalizeEmail, type Country, type Currency, type Customer } from '@fena-test-task/shared';
import { CustomersRepository } from './customers.repository';
import type { CustomerRow } from './customers.schema';

/** Input to create or update a customer by email. */
export interface CustomerInput {
  name: string;
  email: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
}

/** Customers as other modules see them. Other modules call this, never the table. */
@Injectable()
export class CustomersService {
  constructor(private readonly repository: CustomersRepository) {}

  /** Finds a customer by email, ignoring case and surrounding spaces. */
  async findByEmail(email: string): Promise<Customer | null> {
    const row = await this.repository.findByEmail(normalizeEmail(email));
    return row ? toCustomer(row) : null;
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

  /** Creates the customer, or updates name, country and currency of the one with this email. */
  async upsertByEmail(input: CustomerInput): Promise<Customer> {
    const row = await this.repository.upsertByEmail({
      ...input,
      email: normalizeEmail(input.email),
    });
    return toCustomer(row);
  }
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
