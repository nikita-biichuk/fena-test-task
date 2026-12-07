import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CouponsModule } from '../coupons';
import { CustomersModule } from '../customers';
import { NotificationsModule } from '../notifications';
import { OrdersModule } from '../orders';
import { RefundsModule } from '../refunds';
import { TicketsCoreModule } from '../tickets';
import { AccountDeletionService } from './account-deletion.service';
import { AccountEditService } from './account-edit.service';
import { AccountOverviewService } from './account-overview.service';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';

@Module({
  imports: [
    AuditModule,
    AuthModule,
    CouponsModule,
    CustomersModule,
    IdempotencyModule,
    NotificationsModule,
    OrdersModule,
    RefundsModule,
    TicketsCoreModule,
  ],
  controllers: [AccountController],
  providers: [AccountService, AccountEditService, AccountDeletionService, AccountOverviewService],
  exports: [AccountEditService, AccountDeletionService],
})
export class AccountModule {}
