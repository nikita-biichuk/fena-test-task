import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminCouponListQuerySchema,
  adminCouponRedemptionListQuerySchema,
  assignCouponRequestSchema,
  createCouponRequestSchema,
  type AdminCoupon,
  type AdminCouponDetail,
  type AdminCouponListResponse,
  type AdminCouponRedemptionListResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminCouponsService } from './admin-coupons.service';

class CouponListQueryDto extends createZodDto(adminCouponListQuerySchema) {}
class RedemptionListQueryDto extends createZodDto(adminCouponRedemptionListQuerySchema) {}
class CreateCouponDto extends createZodDto(createCouponRequestSchema) {}
class AssignCouponDto extends createZodDto(assignCouponRequestSchema) {}

@Controller('admin/coupons')
@UseGuards(AdminGuard)
export class AdminCouponsController {
  constructor(private readonly coupons: AdminCouponsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: CouponListQueryDto): Promise<AdminCouponListResponse> {
    return this.coupons.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string): Promise<AdminCouponDetail> {
    return this.coupons.detail(id);
  }

  @Get(':id/redemptions')
  @Header('Cache-Control', 'no-store')
  redemptions(
    @Param('id') id: string,
    @Query() query: RedemptionListQueryDto,
  ): Promise<AdminCouponRedemptionListResponse> {
    return this.coupons.redemptions(id, query);
  }

  /** 409 `COUPON_CODE_TAKEN` for a code that exists. */
  @Post()
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  create(
    @Body() body: CreateCouponDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCoupon> {
    return this.coupons.create(body, adminActor(principal));
  }

  /** 409 `COUPON_ALREADY_EXPIRED` if it already is. */
  @Post(':id/expire')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  expire(@Param('id') id: string, @CurrentPrincipal() principal: Principal): Promise<AdminCoupon> {
    return this.coupons.expire(id, adminActor(principal));
  }

  @Post(':id/assign')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  assign(
    @Param('id') id: string,
    @Body() body: AssignCouponDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCouponDetail> {
    return this.coupons.assign(id, body.emails, adminActor(principal));
  }
}
