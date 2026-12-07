import {
  Controller,
  Headers,
  HttpCode,
  Header,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { IDEMPOTENCY_KEY_HEADER, type AdminOrderActionResponse } from '@fena-test-task/shared';
import { originOf, type OriginRequest } from '../../audit';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import {
  IDEMPOTENT_REPLAYED_HEADER,
  IdempotencyService,
  type IdempotentResult,
  type ReplayResponse,
} from '../../../infrastructure/idempotency';
import { AdminOrderActionsService } from './admin-order-actions.service';

/** Thin: each action is a method of the module that owns the change, and every one needs an `Idempotency-Key`. */
@Controller('admin/orders')
@UseGuards(AdminGuard)
export class AdminOrderActionsController {
  constructor(
    private readonly actions: AdminOrderActionsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post(':id/expire')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  expire(
    @Param('id') id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<AdminOrderActionResponse> {
    return this.answer(
      response,
      this.actions.expire(id, this.contextOf(keyHeader, principal, request)),
    );
  }

  @Post(':id/resend-confirmation')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  resendConfirmation(
    @Param('id') id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<AdminOrderActionResponse> {
    return this.answer(
      response,
      this.actions.resendConfirmation(id, this.contextOf(keyHeader, principal, request)),
    );
  }

  @Post(':id/refund')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  openRefund(
    @Param('id') id: string,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @CurrentPrincipal() principal: Principal,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<AdminOrderActionResponse> {
    return this.answer(
      response,
      this.actions.openRefund(id, this.contextOf(keyHeader, principal, request)),
    );
  }

  private contextOf(keyHeader: string | undefined, principal: Principal, request: OriginRequest) {
    return {
      actor: adminActor(principal),
      idempotencyKey: this.idempotency.parseKey(keyHeader),
      origin: originOf(request),
    };
  }

  private async answer(
    response: ReplayResponse,
    pending: Promise<IdempotentResult<AdminOrderActionResponse>>,
  ): Promise<AdminOrderActionResponse> {
    const result = await pending;
    if (result.replayed) response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    return result.body;
  }
}
