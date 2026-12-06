import type { AccountErrorCode } from '@fena-test-task/shared';
import { ConflictError, UnprocessableError } from '../../infrastructure/errors';
import type { AuditActor } from '../audit';

type Voice = 'customer' | 'admin';

function voiceOf(actor: AuditActor): Voice {
  return actor.type === 'admin' ? 'admin' : 'customer';
}

/** 409 `CUSTOMER_HAS_PENDING_ORDER`; the order's ID is in the problem body so the page can link it. */
export class CustomerHasPendingOrderError extends ConflictError {
  constructor(pendingOrderId: string, what: 'region' | 'deletion', actor: AuditActor) {
    super(pendingOrderMessage(what, voiceOf(actor)), {
      code: 'CUSTOMER_HAS_PENDING_ORDER' satisfies AccountErrorCode,
      extensions: { pendingOrderId },
    });
  }
}

function pendingOrderMessage(what: 'region' | 'deletion', voice: Voice): string {
  if (what === 'region') {
    return voice === 'admin'
      ? 'The delivery country and currency cannot change while the customer has a pending order. Wait until it is paid or expires.'
      : 'Your delivery country and currency cannot change while an order is waiting for payment. Pay it or wait until it expires.';
  }
  return voice === 'admin'
    ? 'This account cannot be deleted while it has an order waiting for payment. Wait until it is paid or expires.'
    : 'Your account cannot be deleted while an order is waiting for payment. Pay it or wait until it expires.';
}

/** 409 `CUSTOMER_HAS_OPEN_REFUND`: a refund that is not yet refunded or rejected blocks a deletion. */
export class CustomerHasOpenRefundError extends ConflictError {
  constructor(actor: AuditActor) {
    super(
      voiceOf(actor) === 'admin'
        ? 'This account cannot be deleted while a refund is still open. Finish or reject it first.'
        : 'Your account cannot be deleted while a refund is still being processed. Try again when it is finished.',
      { code: 'CUSTOMER_HAS_OPEN_REFUND' satisfies AccountErrorCode },
    );
  }
}

/** 422 `ACCOUNT_EMAIL_MISMATCH`: the typed confirmation is not the account's email. */
export class AccountEmailMismatchError extends UnprocessableError {
  constructor() {
    super('The email you typed is not the email of this account.', {
      code: 'ACCOUNT_EMAIL_MISMATCH' satisfies AccountErrorCode,
    });
  }
}
