import type { AdminRefund, CustomerRefund, Customer } from '@fena-test-task/shared';
import { customerStatusOf } from './domain/refund-state';
import type { RefundRow } from './refunds.schema';

/** A refund as its customer sees it: a failed attempt reads as processing and its reason never leaves. */
export function toCustomerRefund(row: RefundRow): CustomerRefund {
  return {
    id: row.id,
    orderId: row.orderId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    status: customerStatusOf(row.status),
    rejectionReason: row.rejectionReason,
    requestedAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** A refund as an admin sees it in the queue, with its customer (unknown if the customer is gone). */
export function toAdminRefund(row: RefundRow, customer: Customer | undefined): AdminRefund {
  return {
    id: row.id,
    orderId: row.orderId,
    customer: {
      id: row.customerId,
      name: customer?.name ?? 'Unknown customer',
      email: customer?.email ?? '',
    },
    amountMinor: row.amountMinor,
    currency: row.currency,
    status: row.status,
    rejectionReason: row.rejectionReason,
    simulatedOutcome: row.simulatedOutcome,
    failureReason: row.failureReason,
    attempts: row.attempts,
    requestedAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}
