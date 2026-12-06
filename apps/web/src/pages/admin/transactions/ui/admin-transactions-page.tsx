import { ArrowLeftRightIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { PAYMENT_OUTCOMES } from '@fena-test-task/shared';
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
import { adminTransactionQueries } from '../api/admin-transactions-queries';
import { TRANSACTION_LIST } from '../model/list-config';
import { TRANSACTION_COLUMNS } from './transactions-columns';

/** `/admin/transactions` */
export function AdminTransactionsPage() {
  const list = useListParams(TRANSACTION_LIST);
  const transactions = useQuery(adminTransactionQueries.list(list.query));

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Transactions"
        description="Every payment attempt, successful or not. A failed attempt keeps its order payable until it expires."
      />
      <ListFilters
        label="Filter transactions"
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
      >
        <SearchField
          main
          label="Search by order ID"
          placeholder="3F2A9C1B"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <SelectFilter
          label="Outcome"
          anyLabel="Any outcome"
          value={values.outcome}
          onChange={(value) => setFilter('outcome', value)}
          options={PAYMENT_OUTCOMES.map((outcome) => ({
            value: outcome,
            label: outcome === 'succeeded' ? 'Succeeded' : 'Failed',
          }))}
        />
        <CurrencyFilter
          value={values.currency}
          onChange={(value) => setFilter('currency', value)}
        />
        <DateRangeFilter
          fromLabel="From"
          toLabel="To"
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
          { kind: 'order', id: values.orderId, onRemove: () => setFilter('orderId', undefined) },
        ]}
      />

      <AdminListView
        query={transactions}
        noun="transactions"
        icon={ArrowLeftRightIcon}
        emptyTitle="No payment attempts yet"
        emptyHint="Attempts appear here when a customer pays an order."
        filtered={list.hasFilters}
        paging={list}
      >
        {(items) => (
          <DataTable
            label="Payment attempts"
            columns={TRANSACTION_COLUMNS}
            data={items}
            minWidth="48rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
