// Public surface of the payments module.
/** Payments module: simulated payments, idempotent pay and My payments. */
export { PaymentsModule } from './payments.module';
/** The seam to a payment provider; the mock implements it. */
export { PaymentProvider } from './provider/payment-provider';
