import { Injectable } from '@nestjs/common';
import { PAYMENT_FAILURE_REASONS, REFUND_FAILURE_REASONS } from '@fena-test-task/shared';
import {
  PaymentProvider,
  type ChargeRequest,
  type ChargeResult,
  type RefundRequest,
  type RefundResult,
} from './payment-provider';

/** Rotates through the reasons by attempt number, so a few failed attempts show different ones. */
function rotate<T>(reasons: readonly [T, ...T[]], attemptNumber: number): T {
  return reasons[(attemptNumber - 1) % reasons.length] as T;
}

/**
 * The simulated provider behind the Pay (success) and Pay (fail) buttons and the admin's Simulate
 * refund buttons. It answers at once and never calls anything. In production it is removed together with the buttons.
 */
@Injectable()
export class MockPaymentProvider extends PaymentProvider {
  readonly name = 'mock';

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    if (request.simulate === 'success') {
      return { outcome: 'succeeded', providerReference: `mock_${request.orderId}` };
    }
    return { outcome: 'failed', reason: rotate(PAYMENT_FAILURE_REASONS, request.attemptNumber) };
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    if (request.simulate === 'success') {
      return { outcome: 'succeeded', providerReference: `mock_refund_${request.refundId}` };
    }
    return { outcome: 'failed', reason: rotate(REFUND_FAILURE_REASONS, request.attemptNumber) };
  }
}
