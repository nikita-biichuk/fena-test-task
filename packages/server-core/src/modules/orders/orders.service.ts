import { Injectable } from '@nestjs/common';
import {
  priceIn,
  type Customer,
  type Order,
  type OrderItemInput,
  type OrderListResponse,
  type PlaceOrderRequest,
  type PlaceOrderResponse,
  type Product,
  type ProductCategory,
  type Quote,
  type QuoteRequest,
  type Settings,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type RequestOrigin } from '../audit';
import type { Principal } from '../auth';
import { CatalogService, hasStockFor } from '../catalog';
import { CouponsService, type UsableCoupon } from '../coupons';
import { CustomersService } from '../customers';
import { TransactionRunner } from '../database';
import { ValidationError } from '../errors';
import { IdempotencyService, type IdempotentResult } from '../idempotency';
import { SettingsService } from '../settings';
import { generateAccessToken, hashAccessToken } from './domain/access-token';
import { firstLineQuantityIssue } from './domain/line-quantity';
import { priceOrder } from './domain/pricing';
import { buildQuote } from './domain/quote';
import type { OrderViewer } from './order-access';
import { OrderExpiryScheduler } from './order-expiry.scheduler';
import { OrderAccessService } from './order-access.service';
import {
  CustomerChangedError,
  OutOfStockError,
  PriceUnavailableError,
  ProductNotFoundError,
  QuoteChangedError,
} from './orders.errors';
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

/** How many orders one page of "My orders" holds. */
export const ORDER_LIST_LIMIT = 50;

/** A priced cart together with the locked products it was priced from. */
interface PreparedOrder {
  quote: Quote;
  /** In ascending product ID order, as locked. */
  products: Product[];
  coupon: UsableCoupon | null;
}

/**
 * Quotes and places orders, and reads them back. All prices are worked out here, in integer
 * minor units, by the domain `priceOrder`; whatever the client sends about money is ignored.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly repository: OrdersRepository,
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
    return (await this.prepare(shopper, request.items, request.couponCode, false, settings)).quote;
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
    const accessToken = generateAccessToken();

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
      const replayToken = generateAccessToken();
      await this.repository.replaceAccessTokenHash(
        result.body.order.id,
        hashAccessToken(replayToken),
      );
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
      const { quote, products, coupon } = await this.prepare(
        shopper,
        request.items,
        request.couponCode,
        true,
        settings,
      );
      if (quote.fingerprint !== request.fingerprint) throw new QuoteChangedError(quote);

      // Last of the locks (products, coupon, then customer, the order every flow takes): it waits
      // for an admin editing this customer, and refuses when the country or currency the order was
      // priced for is no longer the customer's. The admin edit in turn waits for this order to commit
      // and then sees it pending, so a customer never holds an order for a region they no longer have.
      const current = await this.customers.lockForOrder(customer.id);
      if (
        current.deliveryCountry !== customer.deliveryCountry ||
        current.orderCurrency !== customer.orderCurrency
      ) {
        throw new CustomerChangedError();
      }

      // Ascending product ID order, the same order the rows were locked in.
      const quantities = new Map(request.items.map((item) => [item.productId, item.quantity]));
      for (const product of products) {
        const reserved = await this.catalog.reserveStock(
          product.id,
          quantities.get(product.id) as number,
        );
        if (!reserved) throw new OutOfStockError(product.id, product.name);
      }

      const order = await this.repository.insertOrder(
        {
          customerId: customer.id,
          // The customer's own address as locked now, never one from the body: a session order ignores the body email.
          customerEmail: current.email,
          currency: quote.currency,
          deliveryCountry: quote.country,
          vatRatePercent: String(quote.vatRatePercent),
          couponCode: coupon?.code ?? null,
          couponDiscountPercentage: coupon?.discountPercentage ?? null,
          couponCategory: coupon?.category ?? null,
          subtotalMinor: quote.subtotalMinor,
          discountMinor: quote.discountMinor,
          netMinor: quote.netMinor,
          vatMinor: quote.vatMinor,
          totalMinor: quote.totalMinor,
          accessTokenHash: hashAccessToken(accessToken),
        },
        settings.orderExpiryMinutes,
      );
      const lines = await this.repository.insertLines(
        quote.lines.map((line, position) => ({
          orderId: order.id,
          position,
          productId: line.productId,
          productName: line.name,
          category: line.category,
          unitPriceMinor: line.unitPriceMinor,
          quantity: line.quantity,
          subtotalMinor: line.subtotalMinor,
          discountMinor: line.discountMinor,
          netMinor: line.netMinor,
          vatMinor: line.vatMinor,
          totalMinor: line.totalMinor,
        })),
      );
      if (coupon) {
        await this.coupons.reserve({
          couponId: coupon.id,
          customerId: customer.id,
          orderId: order.id,
        });
      }
      await this.audit.record({
        action: 'order.created',
        actor: principal ? { type: 'customer', id: customer.id } : { type: 'anonymous' },
        target: { type: 'order', id: order.id },
        metadata: {
          amountMinor: quote.totalMinor,
          currency: quote.currency,
          placedBy: principal ? 'customer' : 'guest',
          ...(coupon ? { couponCode: coupon.code } : {}),
          ...originMetadata(origin),
        },
      });
      return { order, lines };
    });

    return { order: toOrder(order, lines, await this.repository.databaseNow()) };
  }

  /**
   * One order, for its owner (a customer session) or for whoever holds its private token. Anyone
   * else, or a wrong token, gets 404, so an order's existence is never revealed.
   */
  async get(orderId: string, viewer: OrderViewer): Promise<Order> {
    const { order, serverTime } = await this.access.findViewable(orderId, viewer);
    return toOrder(order, await this.repository.findLines(order.id), serverTime);
  }

  /** One page (50) of the customer's orders, newest first. */
  async listMine(principal: Principal, page = 1): Promise<OrderListResponse> {
    const rows = await this.repository.listForCustomer(
      principal.id,
      ORDER_LIST_LIMIT + 1,
      (page - 1) * ORDER_LIST_LIMIT,
    );
    return {
      orders: rows.slice(0, ORDER_LIST_LIMIT).map(toOrderSummary),
      hasMore: rows.length > ORDER_LIST_LIMIT,
      serverTime: (await this.repository.databaseNow()).toISOString(),
    };
  }

  /**
   * Looks the cart up and prices it. With `lock` the products are locked in ascending ID order
   * and the coupon row after them, for placing an order; without it nothing is held.
   */
  private async prepare(
    shopper: QuoteShopper,
    items: readonly OrderItemInput[],
    couponCode: string | undefined,
    lock: boolean,
    settings: Settings,
  ): Promise<PreparedOrder> {
    const quantityIssue = firstLineQuantityIssue(items, settings.maxQuantityPerLine);
    if (quantityIssue) throw new ValidationError([quantityIssue]);

    const ids = items.map((item) => item.productId);
    const products = lock
      ? await this.catalog.lockForOrder(ids)
      : (await this.catalog.findByIds(ids)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const byId = new Map(products.map((product) => [product.id, product]));

    const priced = items.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new ProductNotFoundError(item.productId);
      const unitPriceMinor = priceIn(product.priceList, shopper.currency);
      if (unitPriceMinor === null) {
        throw new PriceUnavailableError(product.id, product.name, shopper.currency);
      }
      return { product, quantity: item.quantity, unitPriceMinor };
    });
    for (const { product, quantity } of priced) {
      if (!hasStockFor(product, quantity)) throw new OutOfStockError(product.id, product.name);
    }

    const coupon =
      couponCode && shopper.customer
        ? await this.coupons.use({
            customerId: shopper.customer.id,
            code: couponCode,
            lineCategories: priced.map(({ product }) => product.category as ProductCategory | null),
            lock,
            guest: shopper.guest,
          })
        : null;

    const vatRatePercent = settings.vatRates[shopper.country];
    const { lines, totals } = priceOrder({
      lines: priced.map(({ product, quantity, unitPriceMinor }) => ({
        productId: product.id,
        name: product.name,
        category: product.category,
        unitPriceMinor,
        quantity,
      })),
      vatRatePercent,
      coupon,
    });
    const quote = buildQuote({
      currency: shopper.currency,
      country: shopper.country,
      vatRatePercent,
      coupon,
      lines,
      totals,
    });
    return { quote, products, coupon };
  }
}
