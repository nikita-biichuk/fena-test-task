import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { CouponsRepository } from './coupons.repository';
import { CouponsService } from './coupons.service';

/** Discount coupons, their assignment to customers and their redemptions. No HTTP surface. */
@Module({
  imports: [AuditModule],
  providers: [CouponsRepository, CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
