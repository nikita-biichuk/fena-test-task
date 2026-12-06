import { queryOptions } from '@tanstack/react-query';
import {
  adminCouponDetailSchema,
  adminCustomerResponseSchema,
  adminOrderListResponseSchema,
  adminProductResponseSchema,
  orderReference,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listPath } from '@/shared/lib/list-search';

/** The things an ID filter can point at, each read from the admin endpoint that already serves it. */
export type FilterKind = 'customer' | 'order' | 'coupon' | 'product';

/** Query keys of the chip names, so an edit of a record can refresh the chips that show it. */
export const filterNameKeys = {
  kind: (kind: FilterKind) => ['admin', 'filter-name', kind] as const,
  record: (kind: FilterKind, id: string) => ['admin', 'filter-name', kind, id] as const,
};

function named(kind: FilterKind, id: string, path: string, read: (data: unknown) => string | null) {
  return queryOptions({
    queryKey: filterNameKeys.record(kind, id),
    queryFn: ({ signal }) => apiRequest(path, { signal, parse: read }),
  });
}

/** The readable name of the record an ID filter holds; a missing record is `null` or a 404. */
export const filterNameQueries = {
  customer: (id: string) =>
    named('customer', id, `/admin/customers/${id}`, (data) => {
      const { customer } = adminCustomerResponseSchema.parse(data);
      return `${customer.name} (${customer.email})`;
    }),
  // The list answers an order's full ID through its primary key, and is far lighter than the detail.
  order: (id: string) =>
    named('order', id, listPath('/admin/orders', { search: id, limit: 1 }), (data) => {
      // The server lower cases an ID filter, so an upper case ID in the URL still finds its order.
      const found = adminOrderListResponseSchema
        .parse(data)
        .items.find((item) => item.id === id.toLowerCase());
      return found ? orderReference(found.id) : null;
    }),
  coupon: (id: string) =>
    named(
      'coupon',
      id,
      `/admin/coupons/${id}`,
      (data) => adminCouponDetailSchema.parse(data).coupon.code,
    ),
  product: (id: string) =>
    named(
      'product',
      id,
      `/admin/products/${id}`,
      (data) => adminProductResponseSchema.parse(data).product.name,
    ),
};
