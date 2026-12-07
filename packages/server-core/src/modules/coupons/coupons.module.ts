import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { CouponsAdminRepository } from './coupons-admin.repository';
import { CouponsRepository } from './coupons.repository';
import { CouponsAdminService } from './coupons-admin.service';
import { CouponsService } from './coupons.service';

@Module({
  imports: [AuditModule],
  providers: [CouponsRepository, CouponsAdminRepository, CouponsService, CouponsAdminService],
  exports: [CouponsService, CouponsAdminService],
})
export class CouponsModule {}
