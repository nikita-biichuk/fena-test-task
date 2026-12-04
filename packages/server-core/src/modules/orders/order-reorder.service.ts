import { Injectable } from '@nestjs/common';
import type { ProductCategory, ReorderChange, ReorderResponse } from '@fena-test-task/shared';
import { CatalogService } from '../catalog';
import { CouponRejectedError, CouponsService } from '../coupons';
import { CustomersService } from '../customers';
import { NotFoundError } from '../errors';
import { SettingsService } from '../settings';
import { planReorder } from './domain/reorder';
import type { OrderViewer } from './order-access';
import { OrderLifecycleService } from './order-lifecycle.service';
import { OrderNotExpiredError } from './orders.errors';
import { OrdersRepository } from './orders.repository';

/**
 * Reorder of an expired order. It changes nothing: it works out the cart (what can still be
 * bought, and whether the coupon still applies) for the browser to fill. The customer then sees a
 * fresh quote at checkout and places a new order the normal way.
 */
@Injectable()
export class OrderReorderService {
  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly repository: OrdersRepository,
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
    private readonly settings: SettingsService,
  ) {}

  async reorder(orderId: string, viewer: OrderViewer): Promise<ReorderResponse> {
    const { order } = await this.lifecycle.findViewable(orderId, viewer);
    if (order.paymentStatus !== 'expired') throw new OrderNotExpiredError();

    const customer = await this.customers.findById(order.customerId);
    if (!customer) throw new NotFoundError('Order not found.');
    const [lines, settings] = await Promise.all([
      this.repository.findLines(order.id),
      this.settings.getAll(),
    ]);
    const products = new Map(
      (await this.catalog.findByIds(lines.map((line) => line.productId))).map((product) => [
        product.id,
        product,
      ]),
    );
    const plan = planReorder({
      lines: lines.map((line) => ({
        productId: line.productId,
        productName: line.productName,
        quantity: line.quantity,
      })),
      products,
      // The customer's currency today, which is what checkout will price in.
      currency: customer.orderCurrency,
      maxQuantityPerLine: settings.maxQuantityPerLine,
    });

    const changes: ReorderChange[] = [...plan.changes];
    let couponCode: string | null = null;
    if (order.couponCode && plan.items.length > 0) {
      try {
        const coupon = await this.coupons.use({
          customerId: customer.id,
          code: order.couponCode,
          lineCategories: plan.categories as (ProductCategory | null)[],
          lock: false,
        });
        couponCode = coupon.code;
      } catch (error) {
        if (!(error instanceof CouponRejectedError)) throw error;
        changes.push({ kind: 'coupon_dropped', code: order.couponCode, reason: error.reason });
      }
    }
    return { items: plan.items, email: order.customerEmail, couponCode, changes };
  }
}
