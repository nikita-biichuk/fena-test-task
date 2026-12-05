import { Module } from '@nestjs/common';
import { AdminAccountsModule } from '../admin-accounts';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CatalogModule } from '../catalog';
import { CouponsModule } from '../coupons';
import { CustomersModule } from '../customers';
import { NotificationsModule } from '../notifications';
import { OrdersModule } from '../orders';
import { PaymentsModule } from '../payments';
import { RefundsModule } from '../refunds';
import { SettingsModule } from '../settings';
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
import { QueuesBoardController } from './queues/queues-board.controller';
import { QueuesBoard } from './queues/queues-board';

/**
 * The admin area under `/api/admin`: dashboard, orders, transactions, failed emails, settings,
 * templates, customers, products, coupons, refunds, the audit log and Bull Board. Every controller is behind
 * `AdminGuard`. It owns no tables: it reads and writes through each module's exported service, and
 * those services audit every write in the transaction that makes it.
 */
@Module({
  imports: [
    AdminAccountsModule,
    AuditModule,
    AuthModule,
    CatalogModule,
    CouponsModule,
    CustomersModule,
    NotificationsModule,
    OrdersModule,
    PaymentsModule,
    RefundsModule,
    SettingsModule,
  ],
  controllers: [
    DashboardController,
    AdminOrdersController,
    AdminTransactionsController,
    AdminEmailsController,
    AdminSettingsController,
    AdminTemplatesController,
    AdminCustomersController,
    AdminProductsController,
    AdminCouponsController,
    AdminRefundsController,
    AdminAuditController,
    QueuesBoardController,
  ],
  providers: [
    DashboardService,
    AdminAuditService,
    AdminOrdersService,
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
