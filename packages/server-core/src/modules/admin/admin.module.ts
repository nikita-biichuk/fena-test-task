import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { AccountModule } from '../account';
import { AdminAccountsModule } from '../admin-accounts';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CatalogModule } from '../catalog';
import { CouponsModule } from '../coupons';
import { CustomersModule } from '../customers';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule, OrdersModule } from '../orders';
import { PaymentsModule } from '../payments';
import { RefundsModule } from '../refunds';
import { SettingsModule } from '../settings';
import { TicketsModule } from '../tickets';
import { AdminAuditController } from './audit/admin-audit.controller';
import { AdminAuditService } from './audit/admin-audit.service';
import { AdminCouponsController } from './coupons/admin-coupons.controller';
import { AdminCouponsService } from './coupons/admin-coupons.service';
import { AdminCustomersController } from './catalog/admin-customers.controller';
import { AdminCustomersService } from './catalog/admin-customers.service';
import { AdminEmailsController } from './emails/admin-emails.controller';
import { AdminEmailsService } from './emails/admin-emails.service';
import {
  AdminOrdersController,
  AdminTransactionsController,
} from './orders/admin-orders.controller';
import { AdminOrderActionsController } from './orders/admin-order-actions.controller';
import { AdminOrderActionsService } from './orders/admin-order-actions.service';
import { AdminOrdersService } from './orders/admin-orders.service';
import { AdminProductsController } from './catalog/admin-products.controller';
import { AdminProductsService } from './catalog/admin-products.service';
import {
  AdminSettingsController,
  AdminTemplatesController,
} from './settings/admin-settings.controller';
import { AdminSettingsService } from './settings/admin-settings.service';
import { AdminTemplatesService } from './settings/admin-templates.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { AdminRefundsController } from './refunds/admin-refunds.controller';
import { AdminTicketsController } from './tickets/admin-tickets.controller';
import { QueuesBoardController } from './queues/queues-board.controller';
import { QueuesBoard } from './queues/queues-board';

/** Admin controllers, all behind `AdminGuard`. */
@Module({
  imports: [
    AccountModule,
    AdminAccountsModule,
    AuditModule,
    AuthModule,
    CatalogModule,
    CouponsModule,
    CustomersModule,
    IdempotencyModule,
    NotificationsModule,
    OrderLifecycleModule,
    OrdersModule,
    PaymentsModule,
    RefundsModule,
    SettingsModule,
    TicketsModule,
  ],
  controllers: [
    DashboardController,
    AdminOrdersController,
    AdminOrderActionsController,
    AdminTransactionsController,
    AdminEmailsController,
    AdminSettingsController,
    AdminTemplatesController,
    AdminCustomersController,
    AdminProductsController,
    AdminCouponsController,
    AdminRefundsController,
    AdminTicketsController,
    AdminAuditController,
    QueuesBoardController,
  ],
  providers: [
    DashboardService,
    AdminAuditService,
    AdminOrdersService,
    AdminOrderActionsService,
    AdminCustomersService,
    AdminProductsService,
    AdminCouponsService,
    AdminEmailsService,
    AdminSettingsService,
    AdminTemplatesService,
    QueuesBoard,
  ],
})
export class AdminModule {}
