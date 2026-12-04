import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  ORDER_TOKEN_HEADER,
  customerLookupRequestSchema,
  placeOrderRequestSchema,
  quoteRequestSchema,
  type CustomerLookupResponse,
  type Order,
  type OrderListResponse,
  type OrderTimelineResponse,
  type PlaceOrderResponse,
  type Quote,
  type ReorderResponse,
} from '@fena-test-task/shared';
import { originOf, type OriginRequest } from '../audit';
import {
  CurrentPrincipal,
  CustomerGuard,
  OptionalPrincipal,
  OptionalSessionGuard,
  type Principal,
} from '../auth';
import { OrderReorderService } from './order-reorder.service';
import { OrderTimelineService } from './order-timeline.service';
import { OrdersService } from './orders.service';
import { ShopperService } from './shopper.service';

class CustomerLookupDto extends createZodDto(customerLookupRequestSchema) {}
class QuoteRequestDto extends createZodDto(quoteRequestSchema) {}
class PlaceOrderDto extends createZodDto(placeOrderRequestSchema) {}

/** The guest checkout's email step under `/api/checkout`. */
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly shoppers: ShopperService) {}

  /**
   * Checks that an email belongs to an existing customer (404 if not) and returns only what
   * prices depend on. Limited to 10 a minute per IP.
   */
  @Post('customer')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  lookup(
    @Body() body: CustomerLookupDto,
    @Req() request: OriginRequest,
  ): Promise<CustomerLookupResponse> {
    return this.shoppers.lookup(body.email, originOf(request));
  }
}

/** Quotes, order creation and reading orders under `/api/orders`. */
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly timeline: OrderTimelineService,
    private readonly reorders: OrderReorderService,
  ) {}

  /** Prices a cart. Logged in customers send items; guests add an email (or just a country for a preview). */
  @Post('quote')
  @HttpCode(200)
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  quote(
    @Body() body: QuoteRequestDto,
    @OptionalPrincipal() principal: Principal | undefined,
    @Req() request: OriginRequest,
  ): Promise<Quote> {
    return this.orders.quote(principal, body, originOf(request));
  }

  /** Places a pending order, if the fingerprint the customer confirmed is still the server's quote. */
  @Post()
  @HttpCode(201)
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  place(
    @Body() body: PlaceOrderDto,
    @OptionalPrincipal() principal: Principal | undefined,
    @Req() request: OriginRequest,
  ): Promise<PlaceOrderResponse> {
    return this.orders.place(principal, body, originOf(request));
  }

  /** The logged in customer's own orders, newest first. */
  @Get()
  @UseGuards(CustomerGuard)
  @Header('Cache-Control', 'no-store')
  list(@CurrentPrincipal() principal: Principal): Promise<OrderListResponse> {
    return this.orders.listMine(principal);
  }

  /** One order: for its owner's session, or for the private token in the `X-Order-Token` header. Else 404. */
  @Get(':id')
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  get(
    @Param('id') id: string,
    @Headers(ORDER_TOKEN_HEADER) token: string | undefined,
    @OptionalPrincipal() principal: Principal | undefined,
  ): Promise<Order> {
    return this.orders.get(id, { principal, token });
  }

  /**
   * The order's timeline (created, each payment attempt, paid or expired, confirmation email
   * sent), built from audit rows with whitelisted fields only. Same access as the order itself.
   */
  @Get(':id/timeline')
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  getTimeline(
    @Param('id') id: string,
    @Headers(ORDER_TOKEN_HEADER) token: string | undefined,
    @OptionalPrincipal() principal: Principal | undefined,
  ): Promise<OrderTimelineResponse> {
    return this.timeline.timeline(id, { principal, token });
  }

  /**
   * Reorder of an expired order: the cart to fill (what can still be bought, the coupon if still
   * eligible, and what changed). It places nothing: checkout quotes the cart fresh.
   */
  @Post(':id/reorder')
  @HttpCode(200)
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  reorder(
    @Param('id') id: string,
    @Headers(ORDER_TOKEN_HEADER) token: string | undefined,
    @OptionalPrincipal() principal: Principal | undefined,
  ): Promise<ReorderResponse> {
    return this.reorders.reorder(id, { principal, token });
  }
}
