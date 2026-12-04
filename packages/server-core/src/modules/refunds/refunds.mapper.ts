import type {
  AdminRefund,
  CustomerRefund,
  Currency,
  Customer,
  RefundFailureReason,
  RefundSimulatedOutcome,
  RefundStatus,
} from '@fena-test-task/shared';
import { customerStatusOf } from './domain/refund-state';
import type { RefundRow } from './refunds.schema';

/** A refund as its customer sees it: a failed attempt reads as processing and its reason never leaves. */
export function toCustomerRefund(row: RefundRow): CustomerRefund {
  return {
    id: row.id,
    orderId: row.orderId,
    amountMinor: row.amountMinor,
    currency: row.currency as Currency,
    status: customerStatusOf(row.status as RefundStatus),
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
    currency: row.currency as Currency,
    status: row.status as RefundStatus,
    rejectionReason: row.rejectionReason,
    simulatedOutcome: row.simulatedOutcome as RefundSimulatedOutcome | null,
    failureReason: row.failureReason as RefundFailureReason | null,
    attempts: row.attempts,
    requestedAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}
