import type { Currency, PayOrderRequest, PaymentFailureReason } from '@fena-test-task/shared';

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

/**
 * The seam to a payment provider. Only the mock exists. A real provider would implement this and
 * also post its result to a webhook, which would call the same `handleResult`.
 */
export abstract class PaymentProvider {
  /** The provider's name, stored on every attempt. */
  abstract readonly name: string;

  /** Takes the payment. Never throws for a decline: a decline is a `failed` result. */
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;
}
