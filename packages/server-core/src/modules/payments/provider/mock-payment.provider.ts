import { Injectable } from '@nestjs/common';
import { PAYMENT_FAILURE_REASONS } from '@fena-test-task/shared';
import { PaymentProvider, type ChargeRequest, type ChargeResult } from './payment-provider';

/**
 * The simulated provider behind the Pay (success) and Pay (fail) buttons. It answers at once and
 * never calls anything. In production it is removed together with the buttons.
 */
@Injectable()
export class MockPaymentProvider extends PaymentProvider {
  readonly name = 'mock';

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    if (request.simulate === 'success') {
      return { outcome: 'succeeded', providerReference: `mock_${request.orderId}` };
    }
    // Rotates through the reasons, so a few failed attempts show different ones.
    const reason = PAYMENT_FAILURE_REASONS[
      (request.attemptNumber - 1) % PAYMENT_FAILURE_REASONS.length
    ] as (typeof PAYMENT_FAILURE_REASONS)[number];
    return { outcome: 'failed', reason };
  }
}
