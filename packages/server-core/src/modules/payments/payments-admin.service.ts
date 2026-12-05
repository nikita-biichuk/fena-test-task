import { Injectable } from '@nestjs/common';
import type {
  AdminTransactionListQuery,
  Currency,
  ListPage,
  PaymentFailureReason,
  PaymentOutcome,
} from '@fena-test-task/shared';
import { PaymentsRepository } from './payments.repository';
import type { PaymentAttemptRow } from './payments.schema';

export interface PaymentAttemptRecord {
  id: string;
  orderId: string;
  customerId: string;
  amountMinor: number;
  currency: Currency;
  outcome: PaymentOutcome;
  reason: PaymentFailureReason | null;
  provider: string;
  providerReference: string | null;
  createdAt: Date;
}

@Injectable()
export class PaymentsAdminService {
  constructor(private readonly repository: PaymentsRepository) {}

  async list(query: AdminTransactionListQuery): Promise<ListPage<PaymentAttemptRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  async listForOrder(orderId: string): Promise<PaymentAttemptRecord[]> {
    return (await this.repository.listForOrder(orderId)).map(toRecord);
  }
}

function toRecord(row: PaymentAttemptRow): PaymentAttemptRecord {
  return {
    id: row.id,
    orderId: row.orderId,
    customerId: row.customerId,
    amountMinor: row.amountMinor,
    currency: row.currency as Currency,
    outcome: row.outcome as PaymentOutcome,
    reason: row.failureReason as PaymentFailureReason | null,
    provider: row.provider,
    providerReference: row.providerReference,
    createdAt: row.createdAt,
  };
}
