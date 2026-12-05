import { TicketPercentIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  AdminListView,
  AdminPageHeader,
  ListFilters,
  SearchField,
  SelectFilter,
} from '@/widgets/admin-layout';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { adminCouponQueries } from '../api/admin-coupons-queries';
import { COUPON_LIST } from '../model/list-config';
import { CreateCouponDialog } from './create-coupon-dialog';
import { COUPON_COLUMNS } from './coupons-columns';

/**
 * `/admin/coupons`: every coupon with how many customers hold it and how often it was used. Create a
 * coupon here; open one to expire it, assign it to customers and see its redemptions.
 */
export function AdminCouponsPage() {
  const list = useListParams(COUPON_LIST);
  const coupons = useQuery(adminCouponQueries.list(list.query));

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
        <SelectFilter
          label="Status"
          anyLabel="Active and expired"
          value={values.status}
          onChange={(value) => setFilter('status', value)}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'expired', label: 'Expired' },
          ]}
        />
      </ListFilters>

      <AdminListView
        query={coupons}
        noun="coupons"
        icon={TicketPercentIcon}
        emptyTitle="No coupons yet"
        emptyHint="Create the first coupon with New coupon."
        filtered={list.hasFilters}
        onCursor={list.setCursor}
      >
        {(items) => (
          <DataTable
            label="Coupons"
            columns={COUPON_COLUMNS}
            data={items}
            minWidth="52rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
