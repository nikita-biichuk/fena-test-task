import { useMemo } from 'react';
import { TicketPercentIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { AdminCoupon } from '@fena-test-task/shared';
import {
  AdminListView,
  AdminPageHeader,
  FilterField,
  ListFilters,
  SearchField,
} from '@/widgets/admin-layout';
import { adminCouponPath } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminCouponQueries } from '../api/admin-coupons-api';
import { COUPON_LIST } from '../model/list-config';
import { CouponStatusBadge } from './coupon-status-badge';
import { CreateCouponDialog } from './create-coupon-dialog';

const column = createColumnHelper<AdminCoupon>();

const CATEGORY_LABELS: Record<string, string> = {
  furniture: 'Furniture',
  electronics: 'Electronics',
};

/**
 * `/admin/coupons`: every coupon with how many customers hold it and how often it was used. Create a
 * coupon here; open one to expire it, assign it to customers and see its redemptions.
 */
export function AdminCouponsPage() {
  const list = useListParams<
    (typeof COUPON_LIST.sorts)[number],
    (typeof COUPON_LIST.filters)[number]
  >({
    ...COUPON_LIST,
    sorts: COUPON_LIST.sorts,
    ascendingFirst: COUPON_LIST.ascendingFirst,
    filters: COUPON_LIST.filters,
  });
  const coupons = useQuery(adminCouponQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('code', {
        header: 'Code',
        enableSorting: true,
        cell: (info) => (
          <Link
            to={adminCouponPath(info.row.original.id)}
            className="font-mono font-medium underline-offset-4 hover:underline focus-visible:underline"
            aria-label={`Open coupon ${info.getValue()}`}
          >
            {info.getValue()}
          </Link>
        ),
      }),
      column.accessor('discountPercentage', {
        header: 'Discount',
        enableSorting: true,
        cell: (info) => <span className="tabular-nums">{info.getValue()}%</span>,
      }),
      column.accessor('category', {
        header: 'Applies to',
        cell: (info) =>
          info.getValue() ? CATEGORY_LABELS[info.getValue() as string] : 'All items',
      }),
      column.accessor('expired', {
        header: 'Status',
        cell: (info) => <CouponStatusBadge expired={info.getValue()} />,
      }),
      column.accessor('expiresAt', {
        header: 'Expires',
        enableSorting: true,
        cell: (info) =>
          info.getValue() ? (
            <time dateTime={info.getValue() ?? ''} className="whitespace-nowrap tabular-nums">
              {formatDateTime(info.getValue() ?? '')}
            </time>
          ) : (
            <span className="text-muted-foreground">Never</span>
          ),
      }),
      column.accessor('assignedCount', {
        header: 'Customers',
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      column.display({
        id: 'usage',
        header: 'Used',
        cell: (info) => {
          const { redemptions, maxRedemptions } = info.row.original;
          const used = redemptions.consumed + redemptions.reserved;
          return (
            <span className="tabular-nums">
              {used}
              {maxRedemptions === null ? ' (no limit)' : ` of ${maxRedemptions}`}
            </span>
          );
        },
      }),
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
        title="Coupons"
        description="Create discount codes, give them to customers, and see where they were used."
        actions={<CreateCouponDialog />}
      />
      <ListFilters label="Filter coupons" hasFilters={list.hasFilters} onClear={list.clearFilters}>
        <SearchField
          label="Search by code"
          placeholder="WELCOME10"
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
              <option value="">Active and expired</option>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
            </NativeSelect>
          )}
        </FilterField>
      </ListFilters>

      <AdminListView
        query={coupons}
        noun="coupons"
        icon={TicketPercentIcon}
        emptyTitle="No coupons yet"
        emptyHint="Create the first coupon with New coupon."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Coupons"
            columns={columns}
            data={data.coupons}
            minWidth="52rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
