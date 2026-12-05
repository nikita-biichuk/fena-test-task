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

/** `/api/admin/coupons`: create, expire, assign and see the usage of coupons. Admins only. */
@Controller('admin/coupons')
@UseGuards(AdminGuard)
export class AdminCouponsController {
  constructor(private readonly coupons: AdminCouponsService) {}

  /** One page of coupons. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: CouponListQueryDto): Promise<AdminCouponListResponse> {
    return this.coupons.list(query);
  }

  /** A coupon with the customers who hold it. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string): Promise<AdminCouponDetail> {
    return this.coupons.detail(id);
  }

  /** One page of the redemptions of a coupon, newest first. */
  @Get(':id/redemptions')
  @Header('Cache-Control', 'no-store')
  redemptions(
    @Param('id') id: string,
    @Query() query: RedemptionListQueryDto,
  ): Promise<AdminCouponRedemptionListResponse> {
    return this.coupons.redemptions(id, query);
  }

  /** Creates a coupon. 409 `COUPON_CODE_TAKEN` for a code that exists. */
  @Post()
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  create(
    @Body() body: CreateCouponDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCoupon> {
    return this.coupons.create(body, adminActor(principal));
  }

  /** Expires a coupon now. 409 `COUPON_ALREADY_EXPIRED` if it already is. */
  @Post(':id/expire')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  expire(@Param('id') id: string, @CurrentPrincipal() principal: Principal): Promise<AdminCoupon> {
    return this.coupons.expire(id, adminActor(principal));
  }

  /** Lets the customers with these emails use the coupon. */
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
