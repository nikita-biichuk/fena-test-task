import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import {
  isUuid,
  type AdminOrderListQuery,
  type CustomerOrderListQuery,
  type ListPage,
} from '@fena-test-task/shared';
import {
  containsPattern,
  dayRange,
  DatabaseService,
  keysetPage,
  startsWithPattern,
  type KeysetColumn,
} from '../../../infrastructure/database';
import { orderLines, orders } from '../orders.schema';

// The statuses of the `completed` filter; `orders_completed_created_idx` is partial on the same pair.
const COMPLETED_STATUSES = ['paid', 'refunded'] as const;

// Explicit table names, as Drizzle leaves columns unqualified inside a subquery.
const ITEM_COUNT = sql<number>`(select coalesce(sum(l.quantity), 0)::int from order_lines l where l.order_id = orders.id)`;

// A full order ID is a primary key equality and the 8 character order
// number is a range of it (a UUID's first 8 hex digits are its first
// bytes), so the common lookups use the index; other text is `ILIKE`.
function searchMatch(search: string): SQL | undefined {
  if (isUuid(search)) return eq(orders.id, search.toLowerCase());
  if (/^[0-9a-f]{8}$/i.test(search)) {
    const head = search.toLowerCase();
    return and(
      gte(orders.id, `${head}-0000-0000-0000-000000000000`),
      lte(orders.id, `${head}-ffff-ffff-ffff-ffffffffffff`),
    );
  }
  return or(
    sql`${orders.id}::text ilike ${startsWithPattern(search)}`,
    sql`${orders.customerEmail} ilike ${containsPattern(search)}`,
  );
}

// One customer's orders are few, so the customer index finds them and this only filters them. The
// order number is the start of the ID; a product name is read from the lines, by the order's own
// index on `order_lines`.
function ownOrderSearch(search: string): SQL {
  return sql`(${orders.id}::text ilike ${startsWithPattern(search)} or exists (select 1 from ${orderLines} where ${orderLines.orderId} = ${orders.id} and ${orderLines.productName} ilike ${containsPattern(search)}))`;
}

function withLineOf(productId: string): SQL {
  return inArray(
    orders.id,
    sql`(select ${orderLines.orderId} from ${orderLines} where ${orderLines.productId} = ${productId})`,
  );
}

const ORDER_ID: KeysetColumn = { expression: orders.id, type: 'uuid' };
const ORDER_CREATED: KeysetColumn = { expression: orders.createdAt, type: 'timestamptz' };

const ADMIN_ORDER_SORT_COLUMNS: Record<AdminOrderListQuery['sort'], KeysetColumn> = {
  createdAt: ORDER_CREATED,
  totalMinor: { expression: orders.totalMinor, type: 'bigint' },
  status: { expression: orders.paymentStatus, type: 'text' },
  currency: { expression: orders.currency, type: 'text' },
};

export interface OrderSummaryRow {
  id: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  itemCount: number;
  createdAt: Date;
  expiresAt: Date;
}

interface AdminOrderRow {
  id: string;
  customerId: string;
  customerEmail: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  itemCount: number;
  createdAt: Date;
  paidAt: Date | null;
}

@Injectable()
export class OrderListingRepository {
  constructor(private readonly database: DatabaseService) {}

  listForCustomer(
    customerId: string,
    query: CustomerOrderListQuery,
  ): Promise<ListPage<OrderSummaryRow>> {
    return keysetPage({
      request: {
        scope: 'orders.mine',
        sort: 'createdAt',
        dir: 'desc',
        filters: { customerId, search: query.search },
        cursor: query.cursor,
        limit: query.limit,
      },
      sort: ORDER_CREATED,
      id: ORDER_ID,
      fetch: ({ keys, keyset, orderBy, limit }) =>
        this.database.db
          .select({
            id: orders.id,
            paymentStatus: orders.paymentStatus,
            currency: orders.currency,
            totalMinor: orders.totalMinor,
            itemCount: ITEM_COUNT,
            createdAt: orders.createdAt,
            expiresAt: orders.expiresAt,
            ...keys,
          })
          .from(orders)
          .where(
            and(
              eq(orders.customerId, customerId),
              query.search ? ownOrderSearch(query.search) : undefined,
              keyset,
            ),
          )
          .orderBy(...orderBy)
          .limit(limit),
    });
  }

  listForAdmin(query: AdminOrderListQuery): Promise<ListPage<AdminOrderRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    const where = and(
      query.status === 'completed'
        ? inArray(orders.paymentStatus, [...COMPLETED_STATUSES])
        : query.status
          ? eq(orders.paymentStatus, query.status)
          : undefined,
      query.currency ? eq(orders.currency, query.currency) : undefined,
      ...dayRange(orders.createdAt, query.from, query.to, query.tz),
      query.search ? searchMatch(query.search) : undefined,
      query.customerId ? eq(orders.customerId, query.customerId) : undefined,
      query.couponId ? eq(orders.couponId, query.couponId) : undefined,
      query.productId ? withLineOf(query.productId) : undefined,
    );
    return keysetPage({
      request: { scope: 'admin.orders', sort, dir, filters, cursor, limit },
      sort: ADMIN_ORDER_SORT_COLUMNS[sort],
      id: ORDER_ID,
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({
            id: orders.id,
            customerId: orders.customerId,
            customerEmail: orders.customerEmail,
            paymentStatus: orders.paymentStatus,
            currency: orders.currency,
            totalMinor: orders.totalMinor,
            itemCount: ITEM_COUNT,
            createdAt: orders.createdAt,
            paidAt: orders.paidAt,
            ...keys,
          })
          .from(orders)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }
}
