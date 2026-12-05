import { useMemo } from 'react';
import { ReceiptTextIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import {
  ORDER_PAYMENT_STATUSES,
  formatMoney,
  type AdminOrderListItem,
} from '@fena-test-task/shared';
import { ORDER_STATUS_LABELS, OrderLink, OrderStatusBadge } from '@/entities/order';
import {
  AdminListView,
  AdminPageHeader,
  DateRangeFilter,
  ListFilters,
  SearchField,
  SelectFilter,
  CurrencyFilter,
} from '@/widgets/admin-layout';
import { useListParams } from '@/shared/lib/use-list-params';
import { DateTime } from '@/shared/ui/date-time';
import { DataTable } from '@/shared/ui/data-table';
import { adminOrderQueries } from '../api/admin-orders-queries';
import { ORDER_LIST } from '../model/list-config';

const column = createColumnHelper<AdminOrderListItem>();

/**
 * `/admin/orders`: every order. Filter by status, currency and created date, search by order ID (or
 * its first characters) or by the customer email stored on the order, sort a column, and page. The
 * server does all of it, and the URL holds it, so a view can be shared.
 */
export function AdminOrdersPage() {
  const list = useListParams(ORDER_LIST);
  const orders = useQuery(adminOrderQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('id', {
        header: 'Order',
        cell: (info) => <OrderLink orderId={info.getValue()} />,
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
        cell: (info) => <DateTime value={info.getValue()} />,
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
        <SelectFilter
          label="Status"
          anyLabel="Any status"
          value={values.status}
          onChange={(value) => setFilter('status', value)}
          options={ORDER_PAYMENT_STATUSES.map((status) => ({
            value: status,
            label: ORDER_STATUS_LABELS[status],
          }))}
        />
        <CurrencyFilter
          value={values.currency}
          onChange={(value) => setFilter('currency', value)}
        />
        <DateRangeFilter
          fromLabel="Created from"
          toLabel="Created to"
          from={values.from}
          to={values.to}
          setFilter={setFilter}
        />
      </ListFilters>

      <AdminListView
        query={orders}
        noun="orders"
        icon={ReceiptTextIcon}
        emptyTitle="No orders yet"
        emptyHint="Orders show up here as soon as a customer places one."
        filtered={list.hasFilters}
        onCursor={list.setCursor}
      >
        {(items) => (
          <DataTable
            label="Orders"
            columns={columns}
            data={items}
            minWidth="48rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
