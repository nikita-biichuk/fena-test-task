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
  ORDER_TOKEN_HEADER,
  payOrderRequestSchema,
  type PayOrderResponse,
  type PaymentListResponse,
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
import { PaymentsService } from './payments.service';

class CustomerListQueryDto extends createZodDto(customerListQuerySchema) {}
class PayOrderDto extends createZodDto(payOrderRequestSchema) {}

/** Pay an order. Under `/api/orders/:id/pay`, next to the order routes. */
@Controller('orders')
export class PayOrderController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /**
   * Pays an order (or records a failed attempt). Needs an `Idempotency-Key` header. For the
   * order's owner (a session) or the holder of its private token (`X-Order-Token`). A repeat of
   * the same key returns the stored response with `Idempotent-Replayed: true`.
   */
  @Post(':id/pay')
  @HttpCode(200)
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  async pay(
    @Param('id') id: string,
    @Body() body: PayOrderDto,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @Headers(ORDER_TOKEN_HEADER) token: string | undefined,
    @OptionalPrincipal() principal: Principal | undefined,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<PayOrderResponse> {
    const idempotencyKey = this.idempotency.parseKey(keyHeader);
    const result = await this.payments.pay(id, body, {
      viewer: { principal, token },
      idempotencyKey,
      origin: originOf(request),
    });
    if (result.replayed) response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    return result.body;
  }
}

/** "My payments" under `/api/payments`. */
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** One page (`?cursor=&limit=`) of the logged in customer's payment attempts, newest first. */
  @Get()
  @UseGuards(CustomerGuard)
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: CustomerListQueryDto,
  ): Promise<PaymentListResponse> {
    return this.payments.listMine(principal, query);
  }
}
