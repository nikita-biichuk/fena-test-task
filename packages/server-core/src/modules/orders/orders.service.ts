import { Injectable } from '@nestjs/common';
import {
  type CustomerOrderListQuery,
  type Order,
  type OrderListResponse,
  type PlaceOrderRequest,
  type PlaceOrderResponse,
  type Quote,
  type QuoteRequest,
} from '@fena-test-task/shared';
import { type RequestOrigin } from '../audit';
import { generateSecret, hashSecret, type Principal } from '../auth';
import { ValidationError } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { SettingsService } from '../settings';
import type { OrderViewer } from './access/order-access';
import { OrderExpiryScheduler } from './lifecycle/order-expiry.scheduler';
import { OrderAccessService } from './access/order-access.service';
import { OrderListingRepository } from './listing/order-listing.repository';
import { OrderPlacementService } from './placement/order-placement.service';
import { OrderPricingService } from './placement/order-pricing.service';
import { toOrder, toOrderSummary } from './orders.mapper';
import { OrdersRepository } from './orders.repository';
import { ShopperService, customerShopper } from './placement/shopper.service';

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
    private readonly placement: OrderPlacementService,
    private readonly settings: SettingsService,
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
        body: {
          order: await this.placement.commit({
            principal,
            request,
            customer,
            shopper,
            settings,
            accessToken,
            origin,
          }),
        },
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

  async get(orderId: string, viewer: OrderViewer): Promise<Order> {
    const { order, serverTime } = await this.access.findViewable(orderId, viewer);
    return toOrder(order, await this.repository.findLines(order.id), serverTime);
  }

  async listMine(principal: Principal, query: CustomerOrderListQuery): Promise<OrderListResponse> {
    const { items, nextCursor, prevCursor } = await this.listing.listForCustomer(
      principal.id,
      query,
    );
    return { items: items.map(toOrderSummary), nextCursor, prevCursor };
  }
}
