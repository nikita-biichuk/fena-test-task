import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CatalogModule } from '../catalog';
import { CouponsModule } from '../coupons';
import { CustomersModule } from '../customers';
import { SecurityModule } from '../security';
import { SettingsModule } from '../settings';
import { CheckoutController, OrdersController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { ShopperService } from './shopper.service';

/** Quotes, order creation with stock and coupon reservation, and reading orders. */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CatalogModule,
    CouponsModule,
    CustomersModule,
    SecurityModule,
    SettingsModule,
  ],
  controllers: [CheckoutController, OrdersController],
  providers: [OrdersRepository, ShopperService, OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
