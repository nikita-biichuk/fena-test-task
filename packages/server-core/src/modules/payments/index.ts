// Public surface of the payments module.
/** Payments module: simulated payments, idempotent pay and My payments. */
export { PaymentsModule } from './payments.module';
/** Pays orders and lists a customer's payment attempts. */
export { PaymentsService } from './payments.service';
/** The seam to a payment provider; the mock implements it. */
export { PaymentProvider } from './provider/payment-provider';
/** What a provider is asked to charge. */
export type { ChargeRequest } from './provider/payment-provider';
/** What a provider answers. */
export type { ChargeResult } from './provider/payment-provider';
