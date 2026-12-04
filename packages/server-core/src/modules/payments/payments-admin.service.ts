import { Injectable } from '@nestjs/common';
import type {
  AdminTransactionListQuery,
  Currency,
  PaymentFailureReason,
  PaymentOutcome,
} from '@fena-test-task/shared';
import { PaymentsRepository } from './payments.repository';
import type { PaymentAttemptRow } from './payments.schema';

/** One payment attempt as an admin sees it. */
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

/** What an admin reads from payments: the transactions list and the attempts of one order. Reads only. */
@Injectable()
export class PaymentsAdminService {
  constructor(private readonly repository: PaymentsRepository) {}

  /** One page of payment attempts, filtered and sorted on the server, and how many match in all. */
  async list(
    query: AdminTransactionListQuery,
  ): Promise<{ attempts: PaymentAttemptRecord[]; total: number }> {
    const { rows, total } = await this.repository.listForAdmin(query);
    return { attempts: rows.map(toRecord), total };
  }

  /** Every attempt of one order, oldest first. */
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
