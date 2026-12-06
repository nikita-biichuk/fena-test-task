import { Undo2Icon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { refundQueries } from '@/entities/refund';
import { AdminListView, AdminPageHeader, FilterChips, ListFilters } from '@/widgets/admin-layout';
import { useListParams } from '@/shared/lib/use-list-params';
import { Button } from '@/shared/ui/button';
import { REFUND_LIST } from '../model/list-config';
import {
  REFUND_VIEWS,
  REFUND_VIEW_LABELS,
  defaultRefundView,
  isRefundView,
  serverFilterOf,
} from '../model/views';
import { RefundsTable } from './refunds-table';

/** `/admin/refunds`: open refunds, oldest first; the filters and cursor are in the URL. */
export function AdminRefundsPage() {
  const list = useListParams(REFUND_LIST);
  const { customerId, orderId, status } = list.values;
  const fallback = defaultRefundView(Boolean(customerId || orderId));
  const view = isRefundView(status) ? status : fallback;
  const refunds = useQuery(
    refundQueries.admin({
      status: serverFilterOf(view),
      customerId,
      orderId,
      cursor: list.cursor,
      limit: list.limit,
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Refunds"
        description="Approve or reject requests, then simulate the provider's answer. The worker finishes the refund, and a failed attempt can be retried with the same buttons."
      />

      <ListFilters label="Filter refunds by status">
        {REFUND_VIEWS.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={value === view ? 'selected' : 'outline'}
            aria-pressed={value === view}
            onClick={() => list.setFilter('status', value === fallback ? undefined : value)}
          >
            {REFUND_VIEW_LABELS[value]}
          </Button>
        ))}
      </ListFilters>
      <FilterChips
        chips={[
          {
            kind: 'customer',
            id: customerId,
            onRemove: () => list.setFilter('customerId', undefined),
          },
          { kind: 'order', id: orderId, onRemove: () => list.setFilter('orderId', undefined) },
        ]}
      />

      <AdminListView
        query={refunds}
        noun="refunds"
        icon={Undo2Icon}
        emptyTitle="Nothing waiting"
        emptyHint="There are no open refund requests. New ones appear here."
        filtered={view !== 'open' || list.hasFilters}
        paging={list}
      >
        {(items) => <RefundsTable refunds={items} />}
      </AdminListView>
    </div>
  );
}
