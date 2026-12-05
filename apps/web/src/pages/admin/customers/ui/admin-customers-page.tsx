import { UsersIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { COUNTRIES } from '@fena-test-task/shared';
import {
  AdminListView,
  AdminPageHeader,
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
import { CUSTOMER_COLUMNS } from './customers-columns';

/**
 * `/admin/customers`: every customer. Search by name or email, filter by country and currency, sort
 * and page on the server. Edit a customer's name, email, delivery country and currency; the country and
 * currency stay locked while the customer has a pending order.
 */
export function AdminCustomersPage() {
  const list = useListParams(CUSTOMER_LIST);
  const customers = useQuery(adminCustomerQueries.list(list.query));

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

      <AdminListView
        query={customers}
        noun="customers"
        icon={UsersIcon}
        emptyTitle="No customers yet"
        emptyHint="Customers come from the seed data. Run the seed to add some."
        filtered={list.hasFilters}
        onCursor={list.setCursor}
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
