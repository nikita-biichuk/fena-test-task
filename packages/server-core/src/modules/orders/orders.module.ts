import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CatalogModule } from '../catalog';
import { CouponsModule } from '../coupons';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { SecurityModule } from '../../infrastructure/security';
import { SettingsModule } from '../settings';
import { OrderExpiryScheduler } from './lifecycle/order-expiry.scheduler';
import { OrderLifecycleModule } from './lifecycle/order-lifecycle.module';
import { OrdersAdminService } from './admin-reads/orders-admin.service';
import { OrderReorderService } from './reorder/order-reorder.service';
import { OrderTimelineService } from './timeline/order-timeline.service';
import { CheckoutController, OrdersController } from './orders.controller';
import { OrderPricingService } from './placement/order-pricing.service';
import { OrderListingRepository } from './admin-reads/order-listing.repository';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { ShopperService } from './placement/shopper.service';

@Module({
  imports: [
    AuditModule,
    AuthModule,
    CatalogModule,
    CouponsModule,
    CustomersModule,
    IdempotencyModule,
    OrderLifecycleModule,
    SecurityModule,
    SettingsModule,
  ],
  controllers: [CheckoutController, OrdersController],
  providers: [
    OrdersRepository,
    OrderListingRepository,
    OrderPricingService,
    ShopperService,
    OrdersService,
    OrderExpiryScheduler,
    OrderTimelineService,
    OrderReorderService,
    OrdersAdminService,
  ],
  exports: [OrdersService, OrdersAdminService],
})
export class OrdersModule {}
