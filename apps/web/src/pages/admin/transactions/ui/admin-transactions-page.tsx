import { useMemo } from 'react';
import { ArrowLeftRightIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import {
  CURRENCIES,
  PAYMENT_OUTCOMES,
  formatMoney,
  type AdminPaymentAttempt,
} from '@fena-test-task/shared';
import { OrderLink } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge } from '@/entities/payment';
import {
  AdminListView,
  AdminPageHeader,
  DateRangeFilter,
  FilterField,
  ListFilters,
  SearchField,
} from '@/widgets/admin-layout';
import { useListParams } from '@/shared/lib/use-list-params';
import { DateTime } from '@/shared/ui/date-time';
import { DataTable } from '@/shared/ui/data-table';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminTransactionQueries } from '../api/admin-transactions-queries';
import { TRANSACTION_LIST } from '../model/list-config';

const column = createColumnHelper<AdminPaymentAttempt>();

/**
 * `/admin/transactions`: every payment attempt with its order, amount, outcome and time. Filter by
 * outcome, currency and date, search by order, sort and page, all on the server.
 */
export function AdminTransactionsPage() {
  const list = useListParams(TRANSACTION_LIST);
  const transactions = useQuery(adminTransactionQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('createdAt', {
        header: 'Time',
        enableSorting: true,
        cell: (info) => <DateTime value={info.getValue()} />,
      }),
      column.accessor('orderId', {
        header: 'Order',
        cell: (info) => <OrderLink orderId={info.getValue()} />,
      }),
      column.display({
        id: 'customer',
        header: 'Customer',
        cell: (info) => (
          <span className="break-all">
            {info.row.original.customer?.email ?? 'Unknown customer'}
          </span>
        ),
      }),
      column.accessor('amountMinor', {
        header: 'Amount',
        enableSorting: true,
        cell: (info) => (
          <span className="font-medium tabular-nums">
            {formatMoney(info.getValue(), info.row.original.currency)}
          </span>
        ),
      }),
      column.accessor('outcome', {
        header: 'Outcome',
        enableSorting: true,
        cell: (info) => (
          <div className="flex flex-col items-start gap-1">
            <PaymentOutcomeBadge outcome={info.getValue()} />
            {info.row.original.reason ? (
              <span className="text-xs text-muted-foreground">
                {PAYMENT_FAILURE_LABELS[info.row.original.reason]}
              </span>
            ) : null}
          </div>
        ),
      }),
      column.accessor('providerReference', {
        header: 'Provider reference',
        cell: (info) => (
          <span className="font-mono text-xs break-all text-muted-foreground">
            {info.getValue() ?? '—'}
          </span>
        ),
      }),
    ],
    [],
  );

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
          label="Search by order ID"
          placeholder="3F2A9C1B"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <FilterField label="Outcome">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.outcome ?? ''}
              onChange={(event) => setFilter('outcome', event.target.value || undefined)}
            >
              <option value="">Any outcome</option>
              {PAYMENT_OUTCOMES.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {outcome === 'succeeded' ? 'Succeeded' : 'Failed'}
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
        <DateRangeFilter
          fromLabel="From"
          toLabel="To"
          from={values.from}
          to={values.to}
          setFilter={setFilter}
        />
      </ListFilters>

      <AdminListView
        query={transactions}
        noun="transactions"
        icon={ArrowLeftRightIcon}
        emptyTitle="No payment attempts yet"
        emptyHint="Attempts appear here when a customer pays an order."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Payment attempts"
            columns={columns}
            data={data.transactions}
            minWidth="48rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
