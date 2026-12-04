import { useMemo } from 'react';
import { ClockIcon, UsersIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { COUNTRIES, CURRENCIES, type AdminCustomer } from '@fena-test-task/shared';
import {
  AdminListView,
  AdminPageHeader,
  FilterField,
  ListFilters,
  SearchField,
} from '@/widgets/admin-layout';
import { COUNTRY_LABELS } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { DataTable } from '@/shared/ui/data-table';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminCustomerQueries } from '../api/admin-customers-api';
import { CUSTOMER_LIST } from '../model/list-config';
import { EditCustomerDialog } from './edit-customer-dialog';

const column = createColumnHelper<AdminCustomer>();

/**
 * `/admin/customers`: every customer. Search by name or email, filter by country and currency, sort
 * and page on the server. Edit a customer's name, email, delivery country and currency; the country and
 * currency stay locked while the customer has a pending order.
 */
export function AdminCustomersPage() {
  const list = useListParams<
    (typeof CUSTOMER_LIST.sorts)[number],
    (typeof CUSTOMER_LIST.filters)[number]
  >({
    ...CUSTOMER_LIST,
    sorts: CUSTOMER_LIST.sorts,
    ascendingFirst: CUSTOMER_LIST.ascendingFirst,
    filters: CUSTOMER_LIST.filters,
  });
  const customers = useQuery(adminCustomerQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('name', {
        header: 'Name',
        enableSorting: true,
        cell: (info) => <span className="font-medium">{info.getValue()}</span>,
      }),
      column.accessor('email', {
        header: 'Email',
        enableSorting: true,
        cell: (info) => <span className="break-all">{info.getValue()}</span>,
      }),
      column.display({
        id: 'region',
        header: 'Delivery and currency',
        cell: (info) => (
          <div className="flex flex-col">
            <span>{COUNTRY_LABELS[info.row.original.deliveryCountry]}</span>
            <span className="text-xs text-muted-foreground">{info.row.original.orderCurrency}</span>
          </div>
        ),
      }),
      column.accessor('completedOrdersCount', {
        header: 'Paid orders',
        enableSorting: true,
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      column.accessor('abandonedOrdersCount', {
        header: 'Expired orders',
        enableSorting: true,
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      column.accessor('hasPendingOrder', {
        header: 'Pending order',
        cell: (info) =>
          info.getValue() ? (
            <Badge variant="secondary">
              <ClockIcon aria-hidden="true" />
              Pending
            </Badge>
          ) : (
            <span className="text-muted-foreground">None</span>
          ),
      }),
      column.accessor('createdAt', {
        header: 'Joined',
        enableSorting: true,
        cell: (info) => (
          <time dateTime={info.getValue()} className="whitespace-nowrap tabular-nums">
            {formatDateTime(info.getValue())}
          </time>
        ),
      }),
      column.display({
        id: 'actions',
        header: 'Action',
        cell: (info) => <EditCustomerDialog customer={info.row.original} />,
      }),
    ],
    [],
  );

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Customers"
        description="Fix a customer's details. Country and currency cannot change while an order is waiting for payment."
      />
      <ListFilters
        label="Filter customers"
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
      >
        <SearchField
          label="Search by name or email"
          placeholder="Grace or grace@example.com"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <FilterField label="Delivery country">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.country ?? ''}
              onChange={(event) => setFilter('country', event.target.value || undefined)}
            >
              <option value="">Any country</option>
              {COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {COUNTRY_LABELS[country]}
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
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
      </ListFilters>

      <AdminListView
        query={customers}
        noun="customers"
        icon={UsersIcon}
        emptyTitle="No customers yet"
        emptyHint="Customers come from the seed data. Run the seed to add some."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Customers"
            columns={columns}
            data={data.customers}
            minWidth="56rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
