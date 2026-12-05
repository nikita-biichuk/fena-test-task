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
  customerListQuerySchema,
  requestRefundBodySchema,
  type OrderRefundResponse,
  type RefundListResponse,
  type RefundResponse,
} from '@fena-test-task/shared';
import { originOf, type OriginRequest } from '../audit';
import { CurrentPrincipal, CustomerGuard, type Principal } from '../auth';
import {
  IDEMPOTENT_REPLAYED_HEADER,
  IdempotencyService,
  type ReplayResponse,
} from '../../infrastructure/idempotency';
import { RefundsService } from './refunds.service';

class RequestRefundDto extends createZodDto(requestRefundBodySchema) {}
class CustomerListQueryDto extends createZodDto(customerListQuerySchema) {}

/** A customer's refund routes under `/api/orders/:id/refund`, next to the order routes. */
@Controller('orders')
@UseGuards(CustomerGuard)
export class OrderRefundController {
  constructor(
    private readonly refunds: RefundsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * Requests a full refund of the customer's own paid order. Needs an `Idempotency-Key` header,
   * scoped per order and kept 24 hours; a repeat of the same key returns the stored answer with
   * `Idempotent-Replayed: true`. 409 with a refund code when the order is not paid, already has an
   * open or completed refund, or is past `refundWindowDays`. Another customer's order is 404.
   */
  @Post(':id/refund')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  async request(
    @Param('id') id: string,
    @Body() _body: RequestRefundDto,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<RefundResponse> {
    const idempotencyKey = this.idempotency.parseKey(keyHeader);
    const result = await this.refunds.request(id, principal, {
      idempotencyKey,
      origin: originOf(request),
    });
    if (result.replayed) response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    return result.body;
  }

  /** The refund of one of the customer's orders (for the order page), or `null` when there is none. */
  @Get(':id/refund')
  @Header('Cache-Control', 'no-store')
  find(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<OrderRefundResponse> {
    return this.refunds.findForOrder(id, principal);
  }
}

/** "My refund requests" under `/api/refunds`. */
@Controller('refunds')
export class CustomerRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  /** One page (`?cursor=&limit=`) of the logged in customer's refund requests, newest first. */
  @Get()
  @UseGuards(CustomerGuard)
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: CustomerListQueryDto,
  ): Promise<RefundListResponse> {
    return this.refunds.listMine(principal, query);
  }
}
