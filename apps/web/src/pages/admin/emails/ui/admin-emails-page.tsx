import { useMemo } from 'react';
import { MailCheckIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { EMAIL_TYPES } from '@fena-test-task/shared';
import { AdminListView, AdminPageHeader, ListFilters, SelectFilter } from '@/widgets/admin-layout';
import { EMAIL_TYPE_LABELS } from '@/shared/config';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { adminEmailQueries } from '../api/admin-emails-queries';
import { useRetryEmail } from '../api/retry-email-mutation';
import { EMAIL_LIST } from '../model/list-config';
import { emailColumns } from './emails-columns';
import { RetryAllDialog } from './retry-all-dialog';

/** `/admin/emails`: the email outbox, read from Postgres so it survives a Redis flush. */
export function AdminEmailsPage() {
  const list = useListParams(EMAIL_LIST);
  const emails = useQuery(adminEmailQueries.list(list.query));
  const retry = useRetryEmail();

  const columns = useMemo(() => emailColumns(retry), [retry]);

  const { values, setFilter } = list;
  const typeFilter = EMAIL_TYPES.find((type) => type === values.type);
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Failed emails"
        description="Emails that could not be sent after every attempt. Payment and orders were never affected. Retry sends the same content again."
        actions={
          emails.data && emails.data.items.length > 0 ? (
            <RetryAllDialog
              filter={typeFilter ? { type: typeFilter } : {}}
              scopeLabel={typeFilter ? EMAIL_TYPE_LABELS[typeFilter].toLowerCase() : undefined}
            />
          ) : null
        }
      />

      <ListFilters
        label="Filter failed emails"
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
      >
        <SelectFilter
          label="Email type"
          anyLabel="Any type"
          value={values.type}
          onChange={(value) => setFilter('type', value)}
          options={EMAIL_TYPES.map((type) => ({ value: type, label: EMAIL_TYPE_LABELS[type] }))}
        />
      </ListFilters>

      <AdminListView
        query={emails}
        noun="emails"
        icon={MailCheckIcon}
        emptyTitle="No failed emails"
        emptyHint="Every email was delivered, or is still waiting its turn. Failures appear here."
        filtered={list.hasFilters}
        paging={list}
        columns={columns}
      >
        {(items) => (
          <DataTable
            label="Failed emails"
            columns={columns}
            data={items}
            minWidth="52rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
