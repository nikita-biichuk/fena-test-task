import { InboxIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  ADMIN_TICKET_FILTERS,
  TICKET_FILTER_LABELS,
  ticketQueries,
  type AdminTicketFilter,
} from '@/entities/ticket';
import { AdminListView, AdminPageHeader, ListFilters } from '@/widgets/admin-layout';
import { isOneOf } from '@/shared/lib/is-one-of';
import { useListParams } from '@/shared/lib/use-list-params';
import { Button } from '@/shared/ui/button';
import { TICKET_LIST } from '../model/list-config';
import { TICKET_COLUMNS, TicketsTable } from './tickets-columns';

const DEFAULT_FILTER: AdminTicketFilter = 'open';

const isFilter = isOneOf(ADMIN_TICKET_FILTERS);

/** `/admin/tickets`: open tickets by default, newest first; the status and the cursor are in the URL. */
export function AdminTicketsPage() {
  const list = useListParams(TICKET_LIST);
  const status = isFilter(list.values.status) ? list.values.status : DEFAULT_FILTER;
  const tickets = useQuery(ticketQueries.list({ status, cursor: list.cursor, limit: list.limit }));

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Tickets"
        description="Messages from the Contact support button. Open one to reply from your own mail client, then close it."
      />

      <ListFilters label="Filter tickets by status">
        {ADMIN_TICKET_FILTERS.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={value === status ? 'selected' : 'outline'}
            aria-pressed={value === status}
            onClick={() => list.setFilter('status', value === DEFAULT_FILTER ? undefined : value)}
          >
            {TICKET_FILTER_LABELS[value]}
          </Button>
        ))}
      </ListFilters>

      <AdminListView
        query={tickets}
        noun="tickets"
        icon={InboxIcon}
        emptyTitle="No tickets waiting"
        emptyHint="Messages sent with the Contact support button appear here."
        filtered={status !== DEFAULT_FILTER}
        paging={list}
        columns={TICKET_COLUMNS}
        stackOnPhone
      >
        {(items) => <TicketsTable tickets={items} />}
      </AdminListView>
    </div>
  );
}
