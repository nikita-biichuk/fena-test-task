import { useMemo } from 'react';
import { ReceiptTextIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  CURRENCIES,
  ORDER_PAYMENT_STATUSES,
  formatMoney,
  type AdminOrderListItem,
  type Currency,
  type OrderPaymentStatus,
} from '@fena-test-task/shared';
import { ORDER_STATUS_LABELS, OrderStatusBadge, orderReference } from '@/entities/order';
import {
  AdminListView,
  AdminPageHeader,
  FilterField,
  ListFilters,
  SearchField,
} from '@/widgets/admin-layout';
import { adminOrderPath } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminOrderQueries } from '../api/admin-orders-queries';
import { ORDER_LIST } from '../model/list-config';

const column = createColumnHelper<AdminOrderListItem>();

/**
 * `/admin/orders`: every order. Filter by status, currency and created date, search by order ID (or
 * its first characters) or by the customer email stored on the order, sort a column, and page. The
 * server does all of it, and the URL holds it, so a view can be shared.
 */
export function AdminOrdersPage() {
  const list = useListParams<
    (typeof ORDER_LIST.sorts)[number],
    (typeof ORDER_LIST.filters)[number]
  >({
    ...ORDER_LIST,
    sorts: ORDER_LIST.sorts,
    ascendingFirst: ORDER_LIST.ascendingFirst,
    filters: ORDER_LIST.filters,
  });
  const orders = useQuery(adminOrderQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('id', {
        header: 'Order',
        cell: (info) => (
          <Link
            to={adminOrderPath(info.getValue())}
            className="font-medium underline-offset-4 hover:underline focus-visible:underline"
            aria-label={`Open order ${orderReference(info.getValue())}`}
          >
            {orderReference(info.getValue())}
          </Link>
        ),
      }),
      column.accessor('customerEmail', {
        header: 'Customer email',
        cell: (info) => <span className="break-all">{info.getValue()}</span>,
      }),
      column.accessor('status', {
        header: 'Status',
        enableSorting: true,
        cell: (info) => <OrderStatusBadge status={info.getValue()} />,
      }),
      column.accessor('currency', { header: 'Currency', enableSorting: true }),
      column.accessor('totalMinor', {
        header: 'Total',
        enableSorting: true,
        cell: (info) => (
          <span className="font-medium tabular-nums">
            {formatMoney(info.getValue(), info.row.original.currency)}
          </span>
        ),
      }),
      column.accessor('itemCount', { header: 'Items', cell: (info) => info.getValue() }),
      column.accessor('createdAt', {
        header: 'Created',
        enableSorting: true,
        cell: (info) => (
          <time dateTime={info.getValue()} className="whitespace-nowrap tabular-nums">
            {formatDateTime(info.getValue())}
          </time>
        ),
      }),
    ],
    [],
  );

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Orders"
        description="Find any order and open its full story: lines, payments, refund and timeline."
      />
      <ListFilters label="Filter orders" hasFilters={list.hasFilters} onClear={list.clearFilters}>
        <SearchField
          label="Search by order ID or customer email"
          placeholder="3F2A9C1B or ada@example.com"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <FilterField label="Status">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.status ?? ''}
              onChange={(event) => setFilter('status', event.target.value || undefined)}
            >
              <option value="">Any status</option>
              {ORDER_PAYMENT_STATUSES.map((status: OrderPaymentStatus) => (
                <option key={status} value={status}>
                  {ORDER_STATUS_LABELS[status]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Currency">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.currency ?? ''}
              onChange={(event) => setFilter('currency', event.target.value || undefined)}
            >
              <option value="">Any currency</option>
              {CURRENCIES.map((currency: Currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Created from">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={values.from ?? ''}
              max={values.to}
              onChange={(event) => setFilter('from', event.target.value || undefined)}
            />
          )}
        </FilterField>
        <FilterField label="Created to">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={values.to ?? ''}
              min={values.from}
              onChange={(event) => setFilter('to', event.target.value || undefined)}
            />
          )}
        </FilterField>
      </ListFilters>

      <AdminListView
        query={orders}
        noun="orders"
        icon={ReceiptTextIcon}
        emptyTitle="No orders yet"
        emptyHint="Orders show up here as soon as a customer places one."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Orders"
            columns={columns}
            data={data.orders}
            minWidth="48rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
