import { Injectable } from '@nestjs/common';
import {
  type AdminOrderDetail,
  type AdminOrderListQuery,
  type AdminOrderListResponse,
  type AdminPaymentAttempt,
  type AdminTransactionListQuery,
  type AdminTransactionListResponse,
} from '@fena-test-task/shared';
import { CustomersService } from '../customers';
import { OrdersAdminService } from '../orders';
import { PaymentsAdminService, type PaymentAttemptRecord } from '../payments';
import { RefundsService } from '../refunds';
import { AdminAuditService } from './admin-audit.service';

type Person = { id: string; name: string; email: string };

/** The admin's view of orders and payment attempts: lists and the detail of one order. Reads only. */
@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly orders: OrdersAdminService,
    private readonly payments: PaymentsAdminService,
    private readonly refunds: RefundsService,
    private readonly customers: CustomersService,
    private readonly audit: AdminAuditService,
  ) {}

  /** One page of orders. */
  async list(query: AdminOrderListQuery): Promise<AdminOrderListResponse> {
    const { orders, total } = await this.orders.list(query);
    return {
      orders: orders.map((order) => ({
        ...order,
        createdAt: order.createdAt.toISOString(),
        paidAt: order.paidAt?.toISOString() ?? null,
      })),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /** One order with its customer, payment attempts, refund and full timeline. 404 when there is none. */
  async detail(orderId: string): Promise<AdminOrderDetail> {
    const { order, customerId, paidAt } = await this.orders.find(orderId);
    const [customer, attempts, refund, timeline] = await Promise.all([
      this.customers.findById(customerId),
      this.payments.listForOrder(order.id),
      this.refunds.findForOrderAdmin(order.id),
      this.audit.forOrder(order.id),
    ]);
    const person = customer
      ? { id: customer.id, name: customer.name, email: customer.email }
      : null;
    return {
      order,
      customer: person,
      paidAt: paidAt?.toISOString() ?? null,
      payments: attempts.map((attempt) => toAttempt(attempt, person)),
      refund,
      timeline,
    };
  }

  /** One page of payment attempts, each with its customer. */
  async transactions(query: AdminTransactionListQuery): Promise<AdminTransactionListResponse> {
    const { attempts, total } = await this.payments.list(query);
    const customers = await this.customers.findManyByIds(attempts.map((a) => a.customerId));
    const byId = new Map<string, Person>(
      customers.map((customer) => [
        customer.id,
        { id: customer.id, name: customer.name, email: customer.email },
      ]),
    );
    return {
      transactions: attempts.map((attempt) =>
        toAttempt(attempt, byId.get(attempt.customerId) ?? null),
      ),
      page: query.page,
      pageSize: query.pageSize,
      total,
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
