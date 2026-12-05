import { Injectable } from '@nestjs/common';
import { isUuid, type Order } from '@fena-test-task/shared';
import { NotFoundError } from '../../../infrastructure/errors';
import { assertViewable, type OrderViewer } from './order-access';
import { toOrder } from '../orders.mapper';
import { OrdersRepository, type OrderWithClock } from '../orders.repository';

/**
 * Internal to the orders module: it hands out the raw order row, so it is not in `index.ts`. What
 * another module may know about an order goes through `OrderLifecycleService` as a narrow view.
 */
@Injectable()
export class OrderAccessService {
  constructor(private readonly repository: OrdersRepository) {}

  async findViewable(orderId: string, viewer: OrderViewer): Promise<OrderWithClock> {
    const found = isUuid(orderId) ? await this.repository.findById(orderId) : undefined;
    if (!found) throw new NotFoundError('Order not found.');
    assertViewable(found.order, viewer);
    return found;
  }

  /** No access check: call it for an order already authorized. */
  async readOrder(orderId: string): Promise<Order> {
    const found = await this.repository.findById(orderId);
    if (!found) throw new NotFoundError('Order not found.');
    return toOrder(found.order, await this.repository.findLines(orderId), found.serverTime);
  }
}
