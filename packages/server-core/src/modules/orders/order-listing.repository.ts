import { Injectable } from '@nestjs/common';
import { and, eq, gte, lte, or, sql, type SQL } from 'drizzle-orm';
import {
  isUuid,
  type AdminOrderListQuery,
  type CustomerListQuery,
  type ListPage,
} from '@fena-test-task/shared';
import {
  containsPattern,
  dayRange,
  DatabaseService,
  keysetPage,
  startsWithPattern,
  type KeysetColumn,
} from '../../infrastructure/database';
import { orders } from './orders.schema';

/** The number of items on an order: the sum of its line quantities, for the order lists. */
const ITEM_COUNT = sql<number>`(select coalesce(sum(l.quantity), 0)::int from order_lines l where l.order_id = orders.id)`;

/**
 * What an admin search text matches. A full order ID is an equality on the primary key, and the 8
 * character order number is a range of it (the first 8 hex digits of a UUID are its first bytes),
 * so the most common lookups use the index; neither can be part of an email in practice. Any
 * other text matches the start of the ID or part of the email on the order, by `ILIKE`.
 */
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

const ORDER_ID: KeysetColumn = { expression: orders.id, type: 'uuid' };
const ORDER_CREATED: KeysetColumn = { expression: orders.createdAt, type: 'timestamptz' };

/** The sort columns of the admin orders list. */
const ADMIN_ORDER_SORT_COLUMNS: Record<AdminOrderListQuery['sort'], KeysetColumn> = {
  createdAt: ORDER_CREATED,
  totalMinor: { expression: orders.totalMinor, type: 'bigint' },
  status: { expression: orders.paymentStatus, type: 'text' },
  currency: { expression: orders.currency, type: 'text' },
};

/** A row of the order list. */
export interface OrderSummaryRow {
  id: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  itemCount: number;
  createdAt: Date;
  expiresAt: Date;
}

/** A row of the admin orders list. */
export interface AdminOrderRow {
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

/** Order list queries: the customer's own orders and the admin orders page. */
@Injectable()
export class OrderListingRepository {
  constructor(private readonly database: DatabaseService) {}

  /** One page of the customer's orders, newest first, by keyset on (created_at, id). */
  listForCustomer(
    customerId: string,
    query: CustomerListQuery,
  ): Promise<ListPage<OrderSummaryRow>> {
    return keysetPage({
      request: {
        scope: 'orders.mine',
        sort: 'createdAt',
        dir: 'desc',
        filters: { customerId },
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
            // Written with explicit table names: Drizzle leaves columns unqualified inside a subquery.
            itemCount: ITEM_COUNT,
            createdAt: orders.createdAt,
            expiresAt: orders.expiresAt,
            ...keys,
          })
          .from(orders)
          .where(and(eq(orders.customerId, customerId), keyset))
          .orderBy(...orderBy)
          .limit(limit),
    });
  }

  /** One page of orders for the admin page, by keyset on (sort column, id): ties break on the ID, so a walk never repeats or skips a row. */
  listForAdmin(query: AdminOrderListQuery): Promise<ListPage<AdminOrderRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    // A search is an order ID (or its first characters, such as the 8 character order number) or part of the email on the order.
    // A full ID and the 8 character order number use the primary key index (`searchMatch`).
    const where = and(
      query.status ? eq(orders.paymentStatus, query.status) : undefined,
      query.currency ? eq(orders.currency, query.currency) : undefined,
      ...dayRange(orders.createdAt, query.from, query.to),
      query.search ? searchMatch(query.search) : undefined,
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
