import type {
  Currency,
  PayOrderRequest,
  PaymentFailureReason,
  RefundFailureReason,
  RefundSimulatedOutcome,
} from '@fena-test-task/shared';

/** What the provider is asked to charge. */
export interface ChargeRequest {
  orderId: string;
  amountMinor: number;
  currency: Currency;
  /** Which result a simulated provider should produce. A real provider ignores it. */
  simulate: PayOrderRequest['simulate'];
  /** Which attempt this is for the order, from 1. The mock uses it to vary its failure reasons. */
  attemptNumber: number;
}

/** What the provider answers. Every answer goes through `PaymentsService.handleResult`. */
export type ChargeResult =
  | { outcome: 'succeeded'; providerReference: string }
  | { outcome: 'failed'; reason: PaymentFailureReason };

/** What the provider is asked to refund: always the whole payment of the order. */
export interface RefundRequest {
  refundId: string;
  orderId: string;
  amountMinor: number;
  currency: Currency;
  /** Which result a simulated provider should produce. A real provider ignores it. */
  simulate: RefundSimulatedOutcome;
  /** Which attempt this is for the refund, from 1. The mock uses it to vary its failure reasons. */
  attemptNumber: number;
}

/** What the provider answers to a refund. Every answer goes through `RefundProcessingService.handleResult`. */
export type RefundResult =
  | { outcome: 'succeeded'; providerReference: string }
  | { outcome: 'failed'; reason: RefundFailureReason };

/**
 * The seam to a payment provider, for taking money and for giving it back. Only the mock exists.
 * A real provider would implement this and also post its results to a webhook, which would call
 * the same result handlers (`PaymentsService.handleResult`, `RefundProcessingService.handleResult`).
 */
export abstract class PaymentProvider {
  /** The provider's name, stored on every attempt. */
  abstract readonly name: string;

  /** Takes the payment. Never throws for a decline: a decline is a `failed` result. */
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;

  /** Gives the money of a payment back. Never throws for a refusal: a refusal is a `failed` result. */
  abstract refund(request: RefundRequest): Promise<RefundResult>;
}
