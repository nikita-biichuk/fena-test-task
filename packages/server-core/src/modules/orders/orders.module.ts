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
import { OrdersAdminService } from './orders-admin.service';
import { OrderReorderService } from './order-reorder.service';
import { OrderTimelineService } from './order-timeline.service';
import { CheckoutController, OrdersController } from './orders.controller';
import { OrderPricingService } from './order-pricing.service';
import { OrderListingRepository } from './order-listing.repository';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { ShopperService } from './shopper.service';

/** Quotes, order creation with stock and coupon reservation, reading, the timeline and reorder. */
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
