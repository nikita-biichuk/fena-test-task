import type {
  AdminOrderStatusFilter,
  AdminRefundFilter,
  AuditActorType,
  AuditTargetType,
} from '@fena-test-task/shared';
import { listPath } from '@/shared/lib/list-search';
import { routePaths } from './routes';

interface OrdersFilters {
  customerId?: string | undefined;
  couponId?: string | undefined;
  productId?: string | undefined;
  status?: AdminOrderStatusFilter | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

interface PaymentFilters {
  customerId?: string | undefined;
  orderId?: string | undefined;
}

interface RefundFilters extends PaymentFilters {
  status?: AdminRefundFilter | 'all' | undefined;
}

interface AuditFilters {
  targetType?: AuditTargetType | undefined;
  targetId?: string | undefined;
  actorType?: AuditActorType | undefined;
  actorId?: string | undefined;
}

/**
 * Where a reference in the admin panel leads: a list that opens already filtered by it.
 * An order or a coupon has a detail page instead: `adminOrderPath` and `adminCouponPath` in `routes.ts`.
 */
export const adminLinks = {
  orders: (filters: OrdersFilters) => listPath(routePaths.adminOrders, { ...filters }),
  transactions: (filters: PaymentFilters) => listPath(routePaths.adminTransactions, { ...filters }),
  refunds: (filters: RefundFilters) => listPath(routePaths.adminRefunds, { ...filters }),
  customer: (id: string) => listPath(routePaths.adminCustomers, { id }),
  product: (id: string) => listPath(routePaths.adminProducts, { id }),
  audit: (filters: AuditFilters) => listPath(routePaths.adminAudit, { ...filters }),
};
