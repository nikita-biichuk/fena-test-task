import { Undo2Icon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { ADMIN_FILTER_LABELS, ADMIN_REFUND_FILTERS, refundQueries } from '@/entities/refund';
import { AdminListView, AdminPageHeader, ListFilters } from '@/widgets/admin-layout';
import { isOneOf } from '@/shared/lib/is-one-of';
import { useListParams } from '@/shared/lib/use-list-params';
import { Button } from '@/shared/ui/button';
import { REFUND_LIST } from '../model/list-config';
import { RefundsTable } from './refunds-table';

const isFilter = isOneOf(ADMIN_REFUND_FILTERS);

/**
 * `/admin/refunds`: the queue of refund requests. Open ones (everything not final) come oldest
 * first, so the longest waiting is on top. Each row shows the order, the customer, the amount and
 * the age, and offers the actions its status allows. The filter and the page are in the URL.
 */
export function AdminRefundsPage() {
  const list = useListParams(REFUND_LIST);
  const filter = isFilter(list.values.status) ? list.values.status : 'open';
  const refunds = useQuery(
    refundQueries.admin({ status: filter, page: list.page, pageSize: list.query.pageSize }),
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Refunds"
        description="Approve or reject requests, then simulate the provider's answer. The worker finishes the refund, and a failed attempt can be retried with the same buttons."
      />

      <ListFilters label="Filter refunds by status">
        {ADMIN_REFUND_FILTERS.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={value === filter ? 'default' : 'outline'}
            aria-pressed={value === filter}
            onClick={() => list.setFilter('status', value === 'open' ? undefined : value)}
          >
            {ADMIN_FILTER_LABELS[value]}
          </Button>
        ))}
      </ListFilters>

      <AdminListView
        query={refunds}
        noun="refunds"
        icon={Undo2Icon}
        emptyTitle="Nothing waiting"
        emptyHint="There are no open refund requests. New ones appear here."
        filtered={filter !== 'open'}
        onPage={list.setPage}
      >
        {(data) =>
          data.refunds.length > 0 ? (
            <RefundsTable refunds={data.refunds} />
          ) : (
            <p className="rounded-xl bg-muted p-6 text-muted-foreground">
              There are no refunds on this page. Use Previous to go back to the last page.
            </p>
          )
        }
      </AdminListView>
    </div>
  );
}
