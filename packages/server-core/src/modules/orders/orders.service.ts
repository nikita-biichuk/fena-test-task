import { Injectable } from '@nestjs/common';
import {
  type Customer,
  type CustomerListQuery,
  type Order,
  type OrderListResponse,
  type PlaceOrderRequest,
  type PlaceOrderResponse,
  type Product,
  type Quote,
  type QuoteRequest,
  type Settings,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type RequestOrigin } from '../audit';
import { generateSecret, hashSecret, type Principal } from '../auth';
import { CatalogService } from '../catalog';
import { CouponsService, type UsableCoupon } from '../coupons';
import { AccountSuspendedError, CustomersService, orderingRefusal } from '../customers';
import { TransactionRunner } from '../../infrastructure/database';
import { ValidationError } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { SettingsService } from '../settings';
import type { OrderViewer } from './access/order-access';
import { OrderExpiryScheduler } from './lifecycle/order-expiry.scheduler';
import { OrderAccessService } from './access/order-access.service';
import { OrderListingRepository } from './listing/order-listing.repository';
import { OrderPricingService } from './placement/order-pricing.service';
import { newLineValues, newOrderValues } from './placement/order-records';
import { CustomerChangedError, OutOfStockError, QuoteChangedError } from './orders.errors';
import { toOrder, toOrderSummary } from './orders.mapper';
import { OrdersRepository } from './orders.repository';
import { ShopperService, customerShopper, type QuoteShopper } from './placement/shopper.service';

const PLACE_ORDER_ENDPOINT = 'orders.place';

interface StoredPlacement {
  order: Order;
}

interface PlaceOrderContext {
  idempotencyKey: string;
  origin: RequestOrigin;
}

/** Whatever the client sends about money is ignored. */
@Injectable()
export class OrdersService {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly listing: OrderListingRepository,
    private readonly pricing: OrderPricingService,
    private readonly shoppers: ShopperService,
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly access: OrderAccessService,
    private readonly expiryScheduler: OrderExpiryScheduler,
    private readonly idempotency: IdempotencyService,
  ) {}

  async quote(
    principal: Principal | undefined,
    request: QuoteRequest,
    origin: RequestOrigin,
  ): Promise<Quote> {
    const shopper = await this.shoppers.shopperForQuote(principal, request, origin);
    if (request.couponCode && !shopper.customer) {
      throw new ValidationError([
        { path: 'couponCode', message: 'Enter the email of your account to use a coupon.' },
      ]);
    }
    const settings = await this.settings.getAll();
    const prepared = await this.pricing.prepare(shopper, {
      items: request.items,
      couponCode: request.couponCode,
      lock: false,
      settings,
    });
    return prepared.quote;
  }

  /** Places an order under an idempotency key. */
  async place(
    principal: Principal | undefined,
    request: PlaceOrderRequest,
    context: PlaceOrderContext,
  ): Promise<IdempotentResult<PlaceOrderResponse>> {
    const { origin } = context;
    const customer = await this.shoppers.customerForOrder(
      principal,
      request.email,
      origin,
      'place',
    );
    const shopper = customerShopper(customer, !principal);
    // Read before the transaction opens: a settings reload needs a pool connection of its own.
    const settings = await this.settings.getAll();
    const accessToken = generateSecret();

    const result = await this.idempotency.execute<StoredPlacement>(
      {
        endpoint: PLACE_ORDER_ENDPOINT,
        resourceId: customer.id,
        key: context.idempotencyKey,
        body: request,
      },
      async () => ({
        status: 201,
        body: await this.placeInTransaction(
          principal,
          request,
          customer,
          shopper,
          settings,
          accessToken,
          origin,
        ),
      }),
    );

    if (result.replayed) return { ...result, body: await this.issueReplayToken(result.body.order) };
    // After the commit, so the job never runs early; the sweeper covers a failure.
    await this.expiryScheduler.schedule(
      { id: result.body.order.id, expiresAt: new Date(result.body.order.expiresAt) },
      new Date(result.body.order.serverTime),
    );
    return { ...result, body: { order: result.body.order, accessToken } };
  }

  /** A replay gets a new private token: the answer that carried the first one was lost. */
  private async issueReplayToken(stored: Order): Promise<PlaceOrderResponse> {
    const accessToken = generateSecret();
    await this.repository.replaceAccessTokenHash(stored.id, hashSecret(accessToken));
    return { order: await this.access.readOrder(stored.id), accessToken };
  }

  private async placeInTransaction(
    principal: Principal | undefined,
    request: PlaceOrderRequest,
    customer: Customer,
    shopper: QuoteShopper,
    settings: Settings,
    accessToken: string,
    origin: RequestOrigin,
  ): Promise<StoredPlacement> {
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

    return { order: toOrder(order, lines, await this.repository.databaseNow()) };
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

  async get(orderId: string, viewer: OrderViewer): Promise<Order> {
    const { order, serverTime } = await this.access.findViewable(orderId, viewer);
    return toOrder(order, await this.repository.findLines(order.id), serverTime);
  }

  async listMine(principal: Principal, query: CustomerListQuery): Promise<OrderListResponse> {
    const { items, nextCursor, prevCursor } = await this.listing.listForCustomer(
      principal.id,
      query,
    );
    return { items: items.map(toOrderSummary), nextCursor, prevCursor };
  }
}
