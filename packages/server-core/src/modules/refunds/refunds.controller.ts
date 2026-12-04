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
  adminRefundListQuerySchema,
  customerListQuerySchema,
  isUuid,
  rejectRefundRequestSchema,
  requestRefundBodySchema,
  simulateRefundRequestSchema,
  type AdminRefundListResponse,
  type AdminRefundResponse,
  type OrderRefundResponse,
  type RefundListResponse,
  type RefundResponse,
} from '@fena-test-task/shared';
import { originOf, type OriginRequest } from '../audit';
import { AdminGuard, CurrentPrincipal, CustomerGuard, type Principal } from '../auth';
import {
  IDEMPOTENT_REPLAYED_HEADER,
  IdempotencyService,
  type ReplayResponse,
} from '../idempotency';
import { RefundNotFoundError } from './refunds.errors';
import { RefundsService } from './refunds.service';

class RequestRefundDto extends createZodDto(requestRefundBodySchema) {}
class RejectRefundDto extends createZodDto(rejectRefundRequestSchema) {}
class SimulateRefundDto extends createZodDto(simulateRefundRequestSchema) {}
class CustomerListQueryDto extends createZodDto(customerListQuerySchema) {}
class AdminRefundListQueryDto extends createZodDto(adminRefundListQuerySchema) {}

/** A refund ID from the URL: anything that is not a UUID is simply not found. */
function refundIdOf(value: string): string {
  if (!isUuid(value)) throw new RefundNotFoundError();
  return value;
}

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

  /** One page (50, `?page=`) of the logged in customer's refund requests, newest first. */
  @Get()
  @UseGuards(CustomerGuard)
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: CustomerListQueryDto,
  ): Promise<RefundListResponse> {
    return this.refunds.listMine(principal, query.page);
  }
}

/** The admin refunds queue under `/api/admin/refunds`. Admins only: a customer is 403, no session 401. */
@Controller('admin/refunds')
@UseGuards(AdminGuard)
export class AdminRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  /** One page of the queue. `status` is one status or `open` (everything not final); no `status` lists all. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: AdminRefundListQueryDto): Promise<AdminRefundListResponse> {
    return this.refunds.listForAdmin(query);
  }

  /** Approves a requested refund. 409 `REFUND_INVALID_TRANSITION` if it is not `requested`. */
  @Post(':id/approve')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async approve(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
  ): Promise<AdminRefundResponse> {
    return { refund: await this.refunds.approve(refundIdOf(id), principal.id, originOf(request)) };
  }

  /** Rejects a requested refund. The reason is required and is emailed to the customer. */
  @Post(':id/reject')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async reject(
    @Param('id') id: string,
    @Body() body: RejectRefundDto,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
  ): Promise<AdminRefundResponse> {
    return {
      refund: await this.refunds.reject(
        refundIdOf(id),
        body.reason,
        principal.id,
        originOf(request),
      ),
    };
  }

  /**
   * Simulate refund success or failure: moves an approved (or failed) refund to `processing` and
   * stores the picked outcome on it. The worker finishes it. Used again to retry a failed refund.
   */
  @Post(':id/simulate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async simulate(
    @Param('id') id: string,
    @Body() body: SimulateRefundDto,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
  ): Promise<AdminRefundResponse> {
    return {
      refund: await this.refunds.simulate(
        refundIdOf(id),
        body.outcome,
        principal.id,
        originOf(request),
      ),
    };
  }
}
