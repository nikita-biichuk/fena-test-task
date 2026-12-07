import { Injectable } from '@nestjs/common';
import {
  type AdminOrderDetail,
  type AdminOrderListQuery,
  type AdminOrderListResponse,
  type AdminPaymentAttempt,
  type AdminTransactionListQuery,
  type AdminTransactionListResponse,
} from '@fena-test-task/shared';
import { CustomersService } from '../../customers';
import { OrdersAdminService } from '../../orders';
import { PaymentsAdminService, type PaymentAttemptRecord } from '../../payments';
import { RefundsService } from '../../refunds';
import { AdminAuditService } from '../audit/admin-audit.service';
import { toPerson, type Person } from '../common/person';

@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly orders: OrdersAdminService,
    private readonly payments: PaymentsAdminService,
    private readonly refunds: RefundsService,
    private readonly customers: CustomersService,
    private readonly audit: AdminAuditService,
  ) {}

  async list(query: AdminOrderListQuery): Promise<AdminOrderListResponse> {
    const { items, nextCursor, prevCursor } = await this.orders.list(query);
    return {
      items: items.map((order) => ({
        ...order,
        createdAt: order.createdAt.toISOString(),
        paidAt: order.paidAt?.toISOString() ?? null,
      })),
      nextCursor,
      prevCursor,
    };
  }

  /** 404 when there is none. */
  async detail(orderId: string): Promise<AdminOrderDetail> {
    const { order, customerId, couponId, paidAt } = await this.orders.find(orderId);
    const [customer, attempts, refund, timeline] = await Promise.all([
      this.customers.findById(customerId),
      this.payments.listForOrder(order.id),
      this.refunds.findForOrderAdmin(order.id),
      this.audit.forOrder(order.id),
    ]);
    const person = customer ? toPerson(customer) : null;
    return {
      order,
      customer: person,
      couponId,
      paidAt: paidAt?.toISOString() ?? null,
      payments: attempts.map((attempt) => toAttempt(attempt, person)),
      refund,
      timeline,
    };
  }

  async transactions(query: AdminTransactionListQuery): Promise<AdminTransactionListResponse> {
    const { items: attempts, nextCursor, prevCursor } = await this.payments.list(query);
    const customers = await this.customers.findManyByIds(attempts.map((a) => a.customerId));
    const byId = new Map<string, Person>(
      customers.map((customer) => [customer.id, toPerson(customer)]),
    );
    return {
      items: attempts.map((attempt) => toAttempt(attempt, byId.get(attempt.customerId) ?? null)),
      nextCursor,
      prevCursor,
    };
  }
}

function toAttempt(attempt: PaymentAttemptRecord, customer: Person | null): AdminPaymentAttempt {
  return {
    id: attempt.id,
    orderId: attempt.orderId,
    customer,
    amountMinor: attempt.amountMinor,
    currency: attempt.currency,
    outcome: attempt.outcome,
    reason: attempt.reason,
    provider: attempt.provider,
    providerReference: attempt.providerReference,
    createdAt: attempt.createdAt.toISOString(),
  };
}
