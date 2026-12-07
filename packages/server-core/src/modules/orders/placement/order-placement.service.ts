import { Injectable } from '@nestjs/common';
import type {
  Customer,
  Order,
  PlaceOrderRequest,
  Product,
  Quote,
  Settings,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type RequestOrigin } from '../../audit';
import { hashSecret, type Principal } from '../../auth';
import { CatalogService } from '../../catalog';
import { CouponsService, type UsableCoupon } from '../../coupons';
import { AccountSuspendedError, CustomersService, orderingRefusal } from '../../customers';
import { TransactionRunner } from '../../../infrastructure/database';
import { CustomerChangedError, OutOfStockError, QuoteChangedError } from '../orders.errors';
import { toOrder } from '../orders.mapper';
import { OrdersRepository } from '../orders.repository';
import { OrderPricingService } from './order-pricing.service';
import { newLineValues, newOrderValues } from './order-records';
import type { QuoteShopper } from './shopper.service';

/** What one placement needs, all of it already read before the transaction opens. */
export interface PlacementInput {
  principal: Principal | undefined;
  request: PlaceOrderRequest;
  customer: Customer;
  shopper: QuoteShopper;
  settings: Settings;
  accessToken: string;
  origin: RequestOrigin;
}

/** The transaction of an order: the locks in their fixed order, the stock, the rows and the audit. */
@Injectable()
export class OrderPlacementService {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly pricing: OrderPricingService,
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** Prices again under the locks, writes the order, its lines, the reservation and the audit row, all or nothing. */
  async commit(input: PlacementInput): Promise<Order> {
    const { principal, request, customer, shopper, settings, accessToken, origin } = input;
    const { order, lines } = await this.transactions.run(async () => {
      const { quote, products, coupon } = await this.pricing.prepare(shopper, {
        items: request.items,
        couponCode: request.couponCode,
        lock: true,
        settings,
      });
      if (quote.fingerprint !== request.fingerprint) throw new QuoteChangedError(quote);

      const current = await this.lockUnchangedCustomer(customer);
      await this.reserveStock(products, request);

      const order = await this.repository.insertOrder(
        newOrderValues({
          customerId: customer.id,
          // The customer's own address as locked now, never one from the body: a session order
          // ignores the body email.
          customerEmail: current.email,
          quote,
          coupon,
          accessTokenHash: hashSecret(accessToken),
        }),
        settings.orderExpiryMinutes,
      );
      const lines = await this.repository.insertLines(newLineValues(order.id, quote));
      if (coupon) {
        await this.coupons.reserve({
          couponId: coupon.id,
          customerId: customer.id,
          orderId: order.id,
        });
      }
      await this.recordCreated(order.id, { principal, customer, quote, coupon, origin });
      return { order, lines };
    });

    return toOrder(order, lines, await this.repository.databaseNow());
  }

  // Last of the locks (products, coupon, customer): waits for an admin editing
  // this customer and refuses if the country or currency the order was priced for
  // changed, so a customer never holds an order for a region they no longer have.
  private async lockUnchangedCustomer(customer: Customer): Promise<Customer> {
    const current = await this.customers.lockForOrder(customer.id);
    const refusal = orderingRefusal(current.status);
    // Deleted while this order was being priced: the customer it was priced for is gone, which
    // the web already answers by reading the session and the quote again.
    if (refusal === 'deleted') throw new CustomerChangedError();
    // Suspended while this order was being priced: the order is refused, nothing is written.
    if (refusal === 'suspended') throw new AccountSuspendedError();
    if (
      current.deliveryCountry !== customer.deliveryCountry ||
      current.orderCurrency !== customer.orderCurrency
    ) {
      throw new CustomerChangedError();
    }
    return current;
  }

  private async reserveStock(products: Product[], request: PlaceOrderRequest): Promise<void> {
    const quantities = new Map(request.items.map((item) => [item.productId, item.quantity]));
    // Iterate `products` (locked in ascending ID order), not `request.items`, so stock updates
    // follow the lock order.
    for (const product of products) {
      const reserved = await this.catalog.reserveStock(
        product.id,
        quantities.get(product.id) as number,
      );
      if (!reserved) throw new OutOfStockError(product.id, product.name);
    }
  }

  private async recordCreated(
    orderId: string,
    placement: {
      principal: Principal | undefined;
      customer: Customer;
      quote: Quote;
      coupon: UsableCoupon | null;
      origin: RequestOrigin;
    },
  ): Promise<void> {
    const { principal, customer, quote, coupon, origin } = placement;
    await this.audit.record({
      action: 'order.created',
      actor: principal ? { type: 'customer', id: customer.id } : { type: 'anonymous' },
      target: { type: 'order', id: orderId },
      metadata: {
        amountMinor: quote.totalMinor,
        currency: quote.currency,
        placedBy: principal ? 'customer' : 'guest',
        ...(coupon ? { couponCode: coupon.code } : {}),
        ...originMetadata(origin),
      },
    });
  }
}
