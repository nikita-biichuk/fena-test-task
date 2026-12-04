import { Module } from '@nestjs/common';
import { CouponsRepository } from './coupons.repository';
import { CouponsService } from './coupons.service';

/** Discount coupons, their assignment to customers and their redemptions. No HTTP surface. */
@Module({
  providers: [CouponsRepository, CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
