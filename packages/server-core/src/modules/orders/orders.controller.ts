import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  customerListQuerySchema,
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
import {
  IDEMPOTENT_REPLAYED_HEADER,
  IdempotencyService,
  type ReplayResponse,
} from '../../infrastructure/idempotency';
import { OrderReorderService } from './order-reorder.service';
import { OrderTimelineService } from './order-timeline.service';
import { OrdersService } from './orders.service';
import { ShopperService } from './shopper.service';

class CustomerListQueryDto extends createZodDto(customerListQuerySchema) {}
class CustomerLookupDto extends createZodDto(customerLookupRequestSchema) {}
class QuoteRequestDto extends createZodDto(quoteRequestSchema) {}
class PlaceOrderDto extends createZodDto(placeOrderRequestSchema) {}

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly shoppers: ShopperService) {}

  /** Limited to 10 a minute per IP. */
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

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly timeline: OrderTimelineService,
    private readonly reorders: OrderReorderService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Logged in customers send items; guests add an email (or just a country for a preview). */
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

  /**
   * Needs an `Idempotency-Key` header: a repeat of the same key answers the same order (with a new
   * private token) and `Idempotent-Replayed: true`.
   */
  @Post()
  @HttpCode(201)
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  async place(
    @Body() body: PlaceOrderDto,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @OptionalPrincipal() principal: Principal | undefined,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<PlaceOrderResponse> {
    const idempotencyKey = this.idempotency.parseKey(keyHeader);
    const result = await this.orders.place(principal, body, {
      idempotencyKey,
      origin: originOf(request),
    });
    if (result.replayed) response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    return result.body;
  }

  @Get()
  @UseGuards(CustomerGuard)
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: CustomerListQueryDto,
  ): Promise<OrderListResponse> {
    return this.orders.listMine(principal, query);
  }

  /** For its owner's session, or for the private token in the `X-Order-Token` header. */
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

  /** It places nothing: checkout quotes the cart fresh. */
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
