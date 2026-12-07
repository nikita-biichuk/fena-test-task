import { UsersIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { COUNTRIES, CUSTOMER_STATUSES } from '@fena-test-task/shared';
import {
  AdminListView,
  AdminPageHeader,
  FilterChips,
  idChip,
  ListFilters,
  SearchField,
  SelectFilter,
  CurrencyFilter,
} from '@/widgets/admin-layout';
import { COUNTRY_LABELS } from '@/shared/config';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { adminCustomerQueries } from '../api/admin-customers-queries';
import { CUSTOMER_LIST } from '../model/list-config';
import { CUSTOMER_STATUS_LABELS } from '../config/status-labels';
import { CUSTOMER_COLUMNS } from './customers-columns';

/** `/admin/customers` */
export function AdminCustomersPage() {
  const list = useListParams(CUSTOMER_LIST);
  const customers = useQuery(adminCustomerQueries.list(list.query));

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Customers"
        description="Fix a customer's details, suspend an account or delete it. Country and currency cannot change while an order is waiting for payment."
      />
      <ListFilters
        label="Filter customers"
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
      >
        <SearchField
          main
          label="Search by name or email"
          placeholder="Grace or grace@example.com"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <SelectFilter
          label="Status"
          anyLabel="Any status"
          value={values.status}
          onChange={(value) => setFilter('status', value)}
          options={CUSTOMER_STATUSES.map((status) => ({
            value: status,
            label: CUSTOMER_STATUS_LABELS[status],
          }))}
        />
        <SelectFilter
          label="Delivery country"
          anyLabel="Any country"
          value={values.country}
          onChange={(value) => setFilter('country', value)}
          options={COUNTRIES.map((country) => ({ value: country, label: COUNTRY_LABELS[country] }))}
        />
        <CurrencyFilter
          value={values.currency}
          onChange={(value) => setFilter('currency', value)}
        />
      </ListFilters>
      <FilterChips chips={[idChip('customer', 'id', list)]} />

      <AdminListView
        query={customers}
        noun="customers"
        icon={UsersIcon}
        emptyTitle="No customers yet"
        emptyHint="Customers come from the seed data. Run the seed to add some."
        filtered={list.hasFilters}
        paging={list}
        columns={CUSTOMER_COLUMNS}
        idFilters={['id']}
      >
        {(items) => (
          <DataTable
            label="Customers"
            columns={CUSTOMER_COLUMNS}
            data={items}
            minWidth="56rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
