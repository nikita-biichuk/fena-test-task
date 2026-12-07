/** Payments module: simulated payments, idempotent pay and My payments. */
export { PaymentsModule } from './payments.module';
/** The seam to a payment provider; the mock implements it. */
export { PaymentProvider } from './provider/payment-provider';
/** Worker friendly module that provides only the payment provider (the mock). */
export { PaymentProviderModule } from './provider/payment-provider.module';
/** What a provider answers to a refund. */
export type { RefundResult } from './provider/payment-provider';
/** What an admin reads from payments: the transactions list and the attempts of one order. */
export { PaymentsAdminService } from './payments-admin.service';
/** Queues the confirmation of a paid order again. */
export { ConfirmationResendService } from './confirmation-resend.service';
/** One payment attempt as an admin sees it. */
export type { PaymentAttemptRecord } from './payments-admin.service';
