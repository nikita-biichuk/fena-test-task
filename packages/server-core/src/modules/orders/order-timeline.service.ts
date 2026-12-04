import { Injectable } from '@nestjs/common';
import type { OrderTimelineResponse } from '@fena-test-task/shared';
import { AuditService } from '../audit';
import { buildTimeline } from './domain/timeline';
import type { OrderViewer } from './order-access';
import { OrderLifecycleService } from './order-lifecycle.service';

/** The order timeline, built from the order's audit rows. There is no second event store. */
@Injectable()
export class OrderTimelineService {
  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly audit: AuditService,
  ) {}

  /** The timeline of an order the viewer may use. Each entry carries only whitelisted fields. */
  async timeline(orderId: string, viewer: OrderViewer): Promise<OrderTimelineResponse> {
    const { order } = await this.lifecycle.findViewable(orderId, viewer);
    const rows = await this.audit.listForTarget({ type: 'order', id: order.id });
    return { entries: buildTimeline(rows) };
  }
}
