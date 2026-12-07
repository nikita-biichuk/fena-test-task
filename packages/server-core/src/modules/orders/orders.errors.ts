import type { OrderErrorCode, PaymentErrorCode, Quote } from '@fena-test-task/shared';
import { ConflictError, NotFoundError, UnprocessableError } from '../../infrastructure/errors';

export class CustomerNotFoundError extends NotFoundError {
  constructor() {
    super('No account found for this email. Use the email registered with your account.', {
      code: 'CUSTOMER_NOT_FOUND' satisfies OrderErrorCode,
    });
  }
}

export class ProductNotFoundError extends UnprocessableError {
  constructor(productId: string) {
    super('A product in your cart is no longer sold.', {
      code: 'PRODUCT_NOT_FOUND' satisfies OrderErrorCode,
      extensions: { productId },
    });
  }
}

export class PriceUnavailableError extends UnprocessableError {
  constructor(productId: string, productName: string, currency: string) {
    super(`"${productName}" is not sold in ${currency}.`, {
      code: 'PRICE_UNAVAILABLE' satisfies OrderErrorCode,
      extensions: { productId, productName },
    });
  }
}

export class OutOfStockError extends ConflictError {
  constructor(productId: string, productName: string) {
    super(`"${productName}" does not have enough stock.`, {
      code: 'OUT_OF_STOCK' satisfies OrderErrorCode,
      extensions: { productId, productName },
    });
  }
}

export class QuoteChangedError extends ConflictError {
  constructor(quote: Quote) {
    super('The prices or the cart changed since you last checked. Review the new total.', {
      code: 'QUOTE_CHANGED' satisfies OrderErrorCode,
      extensions: { quote },
    });
  }
}

export class OrderAlreadyPaidError extends ConflictError {
  constructor() {
    super('This order is already paid.', { code: 'ORDER_ALREADY_PAID' satisfies PaymentErrorCode });
  }
}

export class OrderExpiredError extends ConflictError {
  constructor() {
    super('This order expired and can no longer be paid. You can reorder the items.', {
      code: 'ORDER_EXPIRED' satisfies PaymentErrorCode,
    });
  }
}

export class OrderStillPendingError extends ConflictError {
  constructor() {
    super(
      'An order that is still waiting for payment cannot be reordered. Pay it, or wait for it to expire.',
      {
        code: 'ORDER_STILL_PENDING' satisfies OrderErrorCode,
      },
    );
  }
}

export class OrderNotPendingError extends ConflictError {
  constructor(status: string) {
    super(`Only an order waiting for payment can be expired. This one is ${status}.`, {
      code: 'ORDER_NOT_PENDING' satisfies OrderErrorCode,
    });
  }
}

export class OrderNotPaidError extends ConflictError {
  constructor(status: string) {
    super(`Only a paid or refunded order has a confirmation to send. This one is ${status}.`, {
      code: 'ORDER_NOT_PAID' satisfies OrderErrorCode,
    });
  }
}

export class CustomerChangedError extends ConflictError {
  constructor() {
    super(
      'Your account details changed while you were ordering. Review your order and try again.',
      {
        code: 'CUSTOMER_CHANGED' satisfies OrderErrorCode,
      },
    );
  }
}
