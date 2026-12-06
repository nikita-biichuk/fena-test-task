import { ReceiptTextIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { ORDER_PAYMENT_STATUSES } from '@fena-test-task/shared';
import { ORDER_STATUS_LABELS } from '@/entities/order';
import {
  AdminListView,
  AdminPageHeader,
  DateRangeFilter,
  FilterChips,
  ListFilters,
  SearchField,
  SelectFilter,
  CurrencyFilter,
} from '@/widgets/admin-layout';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { adminOrderQueries } from '../api/admin-orders-queries';
import { ORDER_LIST } from '../model/list-config';
import { ORDER_COLUMNS } from './orders-columns';

/** `/admin/orders`: the server does all of it, and the URL holds it, so a view can be shared. */
export function AdminOrdersPage() {
  const list = useListParams(ORDER_LIST);
  const orders = useQuery(adminOrderQueries.list(list.query));

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Orders"
        description="Find any order and open its full story: lines, payments, refund and timeline."
      />
      <ListFilters label="Filter orders" hasFilters={list.hasFilters} onClear={list.clearFilters}>
        <SearchField
          main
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
          options={[
            ...ORDER_PAYMENT_STATUSES.map((status) => ({
              value: status,
              label: ORDER_STATUS_LABELS[status],
            })),
            { value: 'completed', label: 'Completed (paid or refunded)' },
          ]}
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
      <FilterChips
        chips={[
          {
            kind: 'customer',
            id: values.customerId,
            onRemove: () => setFilter('customerId', undefined),
          },
          { kind: 'coupon', id: values.couponId, onRemove: () => setFilter('couponId', undefined) },
          {
            kind: 'product',
            id: values.productId,
            onRemove: () => setFilter('productId', undefined),
          },
        ]}
      />

      <AdminListView
        query={orders}
        noun="orders"
        icon={ReceiptTextIcon}
        emptyTitle="No orders yet"
        emptyHint="Orders show up here as soon as a customer places one."
        filtered={list.hasFilters}
        paging={list}
      >
        {(items) => (
          <DataTable
            label="Orders"
            columns={ORDER_COLUMNS}
            data={items}
            minWidth="48rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
