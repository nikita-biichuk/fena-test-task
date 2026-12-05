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
import { CustomersService } from '../customers';
import { TransactionRunner } from '../../infrastructure/database';
import { ValidationError } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { SettingsService } from '../settings';
import type { OrderViewer } from './access/order-access';
import { OrderExpiryScheduler } from './lifecycle/order-expiry.scheduler';
import { OrderAccessService } from './access/order-access.service';
import { OrderListingRepository } from './order-listing.repository';
import { OrderPricingService } from './order-pricing.service';
import { newLineValues, newOrderValues } from './order-records';
import { CustomerChangedError, OutOfStockError, QuoteChangedError } from './orders.errors';
import { toOrder, toOrderSummary } from './orders.mapper';
import { OrdersRepository } from './orders.repository';
import { ShopperService, type QuoteShopper } from './shopper.service';

/** The idempotency endpoint name of order placement. */
export const PLACE_ORDER_ENDPOINT = 'orders.place';

/** What a stored placement keeps: the order only. The private token is never stored in clear. */
interface StoredPlacement {
  order: Order;
}

/** What one placement needs from the request besides the body. */
export interface PlaceOrderContext {
  idempotencyKey: string;
  origin: RequestOrigin;
}

/**
 * Quotes and places orders, and reads them back. All prices are worked out here, in integer
 * minor units, by the domain `priceOrder`; whatever the client sends about money is ignored.
 */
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

  /** Prices a cart for who is shopping, without holding stock or a coupon. */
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
    return (await this.pricing.prepare(shopper, request.items, request.couponCode, false, settings))
      .quote;
  }

  /**
   * Places a pending order in one transaction. Locks the products in ascending ID order (and the
   * coupon after them), prices the cart again from what is stored, refuses when the fresh quote
   * is not the one the customer confirmed, reserves stock and the coupon redemption, and writes
   * the order with every amount as a snapshot. Needs an idempotency key, scoped to the customer:
   * the key is claimed first and committed, the placement runs under it, and a repeat of the key
   * answers the same order (409 while the first request is running, 422 for another body), so a
   * retry after a lost answer never creates a second order. Only the order is stored; a replay
   * issues a new private token (the answer that carried the first one was lost, or is superseded).
   */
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
    const shopper: QuoteShopper = {
      country: customer.deliveryCountry,
      currency: customer.orderCurrency,
      customer,
      guest: !principal,
    };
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

    if (result.replayed) {
      const replayToken = generateSecret();
      await this.repository.replaceAccessTokenHash(result.body.order.id, hashSecret(replayToken));
      const order = await this.access.readOrder(result.body.order.id);
      return { ...result, body: { order, accessToken: replayToken } };
    }
    // After the commit: the job must never run before the order is visible. A failure here is
    // logged and the sweeper covers it, so an order is never lost to Redis being down.
    const { order } = result.body;
    await this.expiryScheduler.schedule(
      { id: order.id, expiresAt: new Date(order.expiresAt) },
      new Date(order.serverTime),
    );
    return { ...result, body: { order, accessToken } };
  }

  /** The placement transaction, run under the idempotency claim. Joins its transaction. */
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
      const { quote, products, coupon } = await this.pricing.prepare(
        shopper,
        request.items,
        request.couponCode,
        true,
        settings,
      );
      if (quote.fingerprint !== request.fingerprint) throw new QuoteChangedError(quote);

      const current = await this.lockUnchangedCustomer(customer);
      await this.reserveStock(products, request);

      const order = await this.repository.insertOrder(
        newOrderValues({
          customerId: customer.id,
          // The customer's own address as locked now, never one from the body: a session order ignores the body email.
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

  /**
   * Last of the locks (products, coupon, then customer, the order every flow takes): it waits
   * for an admin editing this customer, and refuses when the country or currency the order was
   * priced for is no longer the customer's. The admin edit in turn waits for this order to commit
   * and then sees it pending, so a customer never holds an order for a region they no longer have.
   */
  private async lockUnchangedCustomer(customer: Customer): Promise<Customer> {
    const current = await this.customers.lockForOrder(customer.id);
    if (
      current.deliveryCountry !== customer.deliveryCountry ||
      current.orderCurrency !== customer.orderCurrency
    ) {
      throw new CustomerChangedError();
    }
    return current;
  }

  /** Reserves the stock, products in ascending ID order, the same order they were locked in. */
  private async reserveStock(products: Product[], request: PlaceOrderRequest): Promise<void> {
    const quantities = new Map(request.items.map((item) => [item.productId, item.quantity]));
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

  /**
   * One order, for its owner (a customer session) or for whoever holds its private token. Anyone
   * else, or a wrong token, gets 404, so an order's existence is never revealed.
   */
  async get(orderId: string, viewer: OrderViewer): Promise<Order> {
    const { order, serverTime } = await this.access.findViewable(orderId, viewer);
    return toOrder(order, await this.repository.findLines(order.id), serverTime);
  }

  /** One page of the customer's orders, newest first. */
  async listMine(principal: Principal, query: CustomerListQuery): Promise<OrderListResponse> {
    const { items, nextCursor, prevCursor } = await this.listing.listForCustomer(
      principal.id,
      query,
    );
    return { items: items.map(toOrderSummary), nextCursor, prevCursor };
  }
}
