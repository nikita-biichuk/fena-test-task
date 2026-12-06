import type {
  AdminOrderStatusFilter,
  AuditActorType,
  AuditTargetType,
} from '@fena-test-task/shared';
import { routePaths } from './routes';

type Params = Record<string, string | undefined>;

function withParams(path: string, params: Params): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value) search.set(name, value);
  }
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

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
  status?: string | undefined;
}

interface AuditFilters {
  targetType?: AuditTargetType | undefined;
  targetId?: string | undefined;
  actorType?: AuditActorType | undefined;
  actorId?: string | undefined;
}

/** Where a reference in the admin panel leads: a list that opens already filtered by it. */
export const adminLinks = {
  orders: (filters: OrdersFilters) => withParams(routePaths.adminOrders, { ...filters }),
  transactions: (filters: PaymentFilters) =>
    withParams(routePaths.adminTransactions, { ...filters }),
  refunds: (filters: RefundFilters) => withParams(routePaths.adminRefunds, { ...filters }),
  customer: (id: string) => withParams(routePaths.adminCustomers, { id }),
  product: (id: string) => withParams(routePaths.adminProducts, { id }),
  audit: (filters: AuditFilters) => withParams(routePaths.adminAudit, { ...filters }),
};
