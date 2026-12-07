import { Injectable } from '@nestjs/common';
import type { ReorderChange, ReorderResponse } from '@fena-test-task/shared';
import { CatalogService } from '../../catalog';
import { CouponRejectedError, CouponsService } from '../../coupons';
import { CustomersService } from '../../customers';
import { NotFoundError } from '../../../infrastructure/errors';
import { SettingsService } from '../../settings';
import { planReorder } from '../domain/reorder';
import type { OrderViewer } from '../access/order-access';
import { OrderAccessService } from '../access/order-access.service';
import { OrderStillPendingError } from '../orders.errors';
import { OrdersRepository } from '../orders.repository';

/** Works out the cart the browser refills. */
@Injectable()
export class OrderReorderService {
  constructor(
    private readonly access: OrderAccessService,
    private readonly repository: OrdersRepository,
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
    private readonly settings: SettingsService,
  ) {}

  async reorder(orderId: string, viewer: OrderViewer): Promise<ReorderResponse> {
    const { order } = await this.access.findViewable(orderId, viewer);
    // Any finished order can be bought again; a pending one still has its own items held.
    if (order.paymentStatus === 'pending') throw new OrderStillPendingError();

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
          lineCategories: plan.categories,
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
