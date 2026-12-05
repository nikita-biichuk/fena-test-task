import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminRefundListQuerySchema,
  rejectRefundRequestSchema,
  simulateRefundRequestSchema,
  type AdminRefundListResponse,
  type AdminRefundResponse,
} from '@fena-test-task/shared';
import { originOf, type OriginRequest } from '../../audit';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { RefundsService } from '../../refunds';

class RejectRefundDto extends createZodDto(rejectRefundRequestSchema) {}
class SimulateRefundDto extends createZodDto(simulateRefundRequestSchema) {}
class AdminRefundListQueryDto extends createZodDto(adminRefundListQuerySchema) {}

/**
 * The admin refunds queue under `/api/admin/refunds`. Admins only: a customer is 403, no session 401.
 * Thin: every step is a method of the exported `RefundsService`, which audits it.
 */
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
    return { refund: await this.refunds.approve(id, adminActor(principal), originOf(request)) };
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
      refund: await this.refunds.reject(id, body.reason, adminActor(principal), originOf(request)),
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
        id,
        body.outcome,
        adminActor(principal),
        originOf(request),
      ),
    };
  }
}
