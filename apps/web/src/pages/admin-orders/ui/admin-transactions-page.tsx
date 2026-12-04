import { useMemo } from 'react';
import { ArrowLeftRightIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  CURRENCIES,
  PAYMENT_OUTCOMES,
  formatMoney,
  type AdminPaymentAttempt,
} from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge } from '@/entities/payment';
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
import { TRANSACTION_LIST } from '../model/list-config';

const column = createColumnHelper<AdminPaymentAttempt>();

/**
 * `/admin/transactions`: every payment attempt with its order, amount, outcome and time. Filter by
 * outcome, currency and date, search by order, sort and page, all on the server.
 */
export function AdminTransactionsPage() {
  const list = useListParams<
    (typeof TRANSACTION_LIST.sorts)[number],
    (typeof TRANSACTION_LIST.filters)[number]
  >({
    ...TRANSACTION_LIST,
    sorts: TRANSACTION_LIST.sorts,
    ascendingFirst: TRANSACTION_LIST.ascendingFirst,
    filters: TRANSACTION_LIST.filters,
  });
  const transactions = useQuery(adminOrderQueries.transactions(list.query));

  const columns = useMemo(
    () => [
      column.accessor('createdAt', {
        header: 'Time',
        enableSorting: true,
        cell: (info) => (
          <time dateTime={info.getValue()} className="whitespace-nowrap tabular-nums">
            {formatDateTime(info.getValue())}
          </time>
        ),
      }),
      column.accessor('orderId', {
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
        <FilterField label="From">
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
        <FilterField label="To">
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
