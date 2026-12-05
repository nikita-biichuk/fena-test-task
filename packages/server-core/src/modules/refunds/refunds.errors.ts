import type { RefundErrorCode, RefundStatus } from '@fena-test-task/shared';
import { ConflictError, NotFoundError } from '../../infrastructure/errors';
import type { RefundRefusal } from './domain/refund-request';

const REFUSAL_MESSAGES: Record<RefundRefusal, string> = {
  REFUND_ORDER_NOT_PAID: 'Only a paid order can be refunded.',
  REFUND_ALREADY_EXISTS: 'This order already has an open or completed refund.',
  REFUND_WINDOW_CLOSED: 'The refund window for this order has closed.',
};

/** 409 with a specific refund code: why a refund cannot be requested for this order. */
export class RefundRefusedError extends ConflictError {
  constructor(reason: RefundRefusal) {
    super(REFUSAL_MESSAGES[reason], { code: reason satisfies RefundErrorCode });
  }
}

/** 409 `REFUND_INVALID_TRANSITION`: the refund is not in a status that allows this action. */
export class RefundInvalidTransitionError extends ConflictError {
  constructor(current: RefundStatus, action: string) {
    super(`A refund that is ${current.replace('_', ' ')} cannot be ${action}.`, {
      code: 'REFUND_INVALID_TRANSITION' satisfies RefundErrorCode,
      extensions: { status: current },
    });
  }
}

/** 404: no refund with this ID. */
export class RefundNotFoundError extends NotFoundError {
  constructor() {
    super('Refund not found.');
  }
}
