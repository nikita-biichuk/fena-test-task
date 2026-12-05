import { Module } from '@nestjs/common';
import { MockPaymentProvider } from './mock-payment.provider';
import { PaymentProvider } from './payment-provider';

/**
 * No HTTP, Redis or auth, so the api (paying) and the worker (refunding) both load it. A real
 * provider replaces the `useClass` line (and gets a webhook route).
 */
@Module({
  providers: [{ provide: PaymentProvider, useClass: MockPaymentProvider }],
  exports: [PaymentProvider],
})
export class PaymentProviderModule {}
