import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CatalogModule } from '../catalog';
import { CouponsModule } from '../coupons';
import { CustomersModule } from '../customers';
import { SecurityModule } from '../security';
import { SettingsModule } from '../settings';
import { OrderExpiryScheduler } from './order-expiry.scheduler';
import { OrderLifecycleModule } from './order-lifecycle.module';
import { OrderReorderService } from './order-reorder.service';
import { OrderTimelineService } from './order-timeline.service';
import { CheckoutController, OrdersController } from './orders.controller';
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
    OrderLifecycleModule,
    SecurityModule,
    SettingsModule,
  ],
  controllers: [CheckoutController, OrdersController],
  providers: [
    OrdersRepository,
    ShopperService,
    OrdersService,
    OrderExpiryScheduler,
    OrderTimelineService,
    OrderReorderService,
  ],
  exports: [OrdersService],
})
export class OrdersModule {}
