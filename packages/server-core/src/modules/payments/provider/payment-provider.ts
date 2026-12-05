import type {
  Currency,
  PayOrderRequest,
  PaymentFailureReason,
  RefundFailureReason,
  RefundSimulatedOutcome,
} from '@fena-test-task/shared';

export interface ChargeRequest {
  orderId: string;
  amountMinor: number;
  currency: Currency;
  /** A real provider ignores it. */
  simulate: PayOrderRequest['simulate'];
  /** From 1. The mock uses it to vary its failure reasons. */
  attemptNumber: number;
}

export type ChargeResult =
  | { outcome: 'succeeded'; providerReference: string }
  | { outcome: 'failed'; reason: PaymentFailureReason };

/** Always the whole payment of the order. */
export interface RefundRequest {
  refundId: string;
  orderId: string;
  amountMinor: number;
  currency: Currency;
  /** A real provider ignores it. */
  simulate: RefundSimulatedOutcome;
  /** From 1. The mock uses it to vary its failure reasons. */
  attemptNumber: number;
}

export type RefundResult =
  | { outcome: 'succeeded'; providerReference: string }
  | { outcome: 'failed'; reason: RefundFailureReason };

/**
 * A real provider would implement this and also post its results to a webhook, which would call the
 * same result handlers (`PaymentsService.handleResult`, `RefundProcessingService.handleResult`).
 */
export abstract class PaymentProvider {
  abstract readonly name: string;

  /** A decline is a `failed` result, never a throw. */
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;

  /** A refusal is a `failed` result, never a throw. */
  abstract refund(request: RefundRequest): Promise<RefundResult>;
}
