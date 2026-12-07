import type { Country, Currency, Customer } from '@fena-test-task/shared';
import type { CustomerRow } from './customers.schema';

/** A customer with the times and suspension details the admin page shows. */
export interface CustomerRecord extends Customer {
  createdAt: Date;
  updatedAt: Date;
  suspendedAt: Date | null;
  suspensionReason: string | null;
}

export function toRecord(row: CustomerRow): CustomerRecord {
  return {
    ...toCustomer(row),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    suspendedAt: row.suspendedAt,
    suspensionReason: row.suspensionReason,
  };
}

export function toCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    deliveryCountry: row.deliveryCountry as Country,
    orderCurrency: row.orderCurrency as Currency,
    completedOrdersCount: row.completedOrdersCount,
    abandonedOrdersCount: row.abandonedOrdersCount,
  };
}
