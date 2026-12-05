import type { OrderErrorCode, PaymentErrorCode, Quote } from '@fena-test-task/shared';
import { ConflictError, NotFoundError, UnprocessableError } from '../../infrastructure/errors';

/** 404 `CUSTOMER_NOT_FOUND`: nobody registered this email, so no order can be placed for it. */
export class CustomerNotFoundError extends NotFoundError {
  constructor() {
    super('No account found for this email. Use the email registered with your account.', {
      code: 'CUSTOMER_NOT_FOUND' satisfies OrderErrorCode,
    });
  }
}

/** 422 `PRODUCT_NOT_FOUND`: a product in the cart does not exist. */
export class ProductNotFoundError extends UnprocessableError {
  constructor(productId: string) {
    super('A product in your cart is no longer sold.', {
      code: 'PRODUCT_NOT_FOUND' satisfies OrderErrorCode,
      extensions: { productId },
    });
  }
}

/** 422 `PRICE_UNAVAILABLE`: a product has no price in the customer's currency. Names the product. */
export class PriceUnavailableError extends UnprocessableError {
  constructor(productId: string, productName: string, currency: string) {
    super(`"${productName}" is not sold in ${currency}.`, {
      code: 'PRICE_UNAVAILABLE' satisfies OrderErrorCode,
      extensions: { productId, productName },
    });
  }
}

/** 409 `OUT_OF_STOCK`: not enough units left. Names the product. */
export class OutOfStockError extends ConflictError {
  constructor(productId: string, productName: string) {
    super(`"${productName}" does not have enough stock.`, {
      code: 'OUT_OF_STOCK' satisfies OrderErrorCode,
      extensions: { productId, productName },
    });
  }
}

/** 409 `QUOTE_CHANGED`: the fresh quote differs from the one the customer confirmed. Carries it. */
export class QuoteChangedError extends ConflictError {
  constructor(quote: Quote) {
    super('The prices or the cart changed since you last checked. Review the new total.', {
      code: 'QUOTE_CHANGED' satisfies OrderErrorCode,
      extensions: { quote },
    });
  }
}

/** 409 `ORDER_ALREADY_PAID`: the order is paid, so it cannot be paid again. */
export class OrderAlreadyPaidError extends ConflictError {
  constructor() {
    super('This order is already paid.', { code: 'ORDER_ALREADY_PAID' satisfies PaymentErrorCode });
  }
}

/** 409 `ORDER_EXPIRED`: the order expired, so it can no longer be paid. */
export class OrderExpiredError extends ConflictError {
  constructor() {
    super('This order expired and can no longer be paid. You can reorder the items.', {
      code: 'ORDER_EXPIRED' satisfies PaymentErrorCode,
    });
  }
}

/** 409 `ORDER_NOT_EXPIRED`: only an expired order can be reordered. */
export class OrderNotExpiredError extends ConflictError {
  constructor() {
    super('Only an expired order can be reordered.', {
      code: 'ORDER_NOT_EXPIRED' satisfies OrderErrorCode,
    });
  }
}

/** 409 `CUSTOMER_CHANGED`: an admin changed the customer's country or currency while the order was being placed. */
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
