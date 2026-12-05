import { Injectable } from '@nestjs/common';
import { isUuid, type Order } from '@fena-test-task/shared';
import { NotFoundError } from '../../../infrastructure/errors';
import { assertViewable, type OrderViewer } from './order-access';
import { toOrder } from '../orders.mapper';
import { OrdersRepository, type OrderWithClock } from '../orders.repository';

/** Order access and reads inside orders; it hands out the raw row, so it is not in `index.ts`. */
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
