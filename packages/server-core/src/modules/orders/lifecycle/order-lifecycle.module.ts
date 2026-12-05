import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit';
import { CatalogModule } from '../../catalog';
import { CouponsModule } from '../../coupons';
import { CustomersModule } from '../../customers';
import { OrderAccessService } from '../access/order-access.service';
import { OrderLifecycleService } from './order-lifecycle.service';
import { OrdersRepository } from '../orders.repository';

/**
 * The payment status changes of an order (paid, expired) with everything that follows them. It
 * needs no HTTP, Redis or auth, so both the api (paying) and the worker (expiring) load it.
 */
@Module({
  imports: [AuditModule, CatalogModule, CouponsModule, CustomersModule],
  providers: [OrdersRepository, OrderAccessService, OrderLifecycleService],
  exports: [OrderLifecycleService, OrderAccessService],
})
export class OrderLifecycleModule {}
