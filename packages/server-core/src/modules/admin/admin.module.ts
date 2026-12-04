import { Module } from '@nestjs/common';
import { AdminsModule } from '../admins';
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
import { AdminAuditController } from './admin-audit.controller';
import { AdminAuditService } from './admin-audit.service';
import { AdminCouponsController } from './admin-coupons.controller';
import { AdminCouponsService } from './admin-coupons.service';
import { AdminCustomersController } from './admin-customers.controller';
import { AdminCustomersService } from './admin-customers.service';
import { AdminEmailsController } from './admin-emails.controller';
import { AdminEmailsService } from './admin-emails.service';
import { AdminOrdersController, AdminTransactionsController } from './admin-orders.controller';
import { AdminOrdersService } from './admin-orders.service';
import { AdminProductsController } from './admin-products.controller';
import { AdminProductsService } from './admin-products.service';
import { AdminSettingsController, AdminTemplatesController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminTemplatesService } from './admin-templates.service';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { QueuesBoardController } from './queues-board.controller';
import { QueuesBoard } from './queues-board';

/**
 * The admin area under `/api/admin`: dashboard, orders, transactions, failed emails, settings,
 * templates, customers, products, coupons, the audit log and Bull Board. Every controller is behind
 * `AdminGuard`. It owns no tables: it reads and writes through each module's exported service, and
 * those services audit every write in the transaction that makes it. The refunds queue is in `refunds`.
 */
@Module({
  imports: [
    AdminsModule,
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
