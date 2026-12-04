// Public surface of the payments module.
/** Payments module: simulated payments, idempotent pay and My payments. */
export { PaymentsModule } from './payments.module';
/** The seam to a payment provider; the mock implements it. */
export { PaymentProvider } from './provider/payment-provider';
/** Worker friendly module that provides only the payment provider (the mock). */
export { PaymentProviderModule } from './provider/payment-provider.module';
/** What a provider is asked to refund. */
export type { RefundRequest } from './provider/payment-provider';
/** What a provider answers to a refund. */
export type { RefundResult } from './provider/payment-provider';
