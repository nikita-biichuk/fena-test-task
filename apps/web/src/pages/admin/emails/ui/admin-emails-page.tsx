import { useMemo } from 'react';
import { CircleCheckIcon, MailCheckIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { EMAIL_TYPES } from '@fena-test-task/shared';
import { AdminListView, AdminPageHeader, ListFilters, SelectFilter } from '@/widgets/admin-layout';
import { isApiError } from '@/shared/api';
import { EMAIL_TYPE_LABELS } from '@/shared/config';
import { useListParams } from '@/shared/lib/use-list-params';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { DataTable } from '@/shared/ui/data-table';
import { adminEmailQueries } from '../api/admin-emails-queries';
import { useRetryEmail } from '../api/retry-email-mutation';
import { EMAIL_LIST } from '../model/list-config';
import { emailColumns } from './emails-columns';

/** `/admin/emails`: the email outbox, read from Postgres so it survives a Redis flush. */
export function AdminEmailsPage() {
  const list = useListParams(EMAIL_LIST);
  const emails = useQuery(adminEmailQueries.list(list.query));
  const retry = useRetryEmail();

  const columns = useMemo(() => emailColumns(retry), [retry]);

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Failed emails"
        description="Emails that could not be sent after every attempt. Payment and orders were never affected. Retry sends the same content again."
      />

      <div aria-live="polite" className="empty:hidden">
        {retry.isSuccess ? (
          <Alert>
            <CircleCheckIcon aria-hidden="true" />
            <AlertDescription>
              Queued again. The worker sends it within a few seconds. If it fails again it comes
              back here.
            </AlertDescription>
          </Alert>
        ) : null}
        {retry.isError ? (
          <ErrorAlert>
            {isApiError(retry.error, 'CONFLICT')
              ? 'This email is not failed any more, so there was nothing to retry. The list was refreshed.'
              : isApiError(retry.error) && retry.error.status === 404
                ? 'This email no longer exists.'
                : 'The retry did not go through. Try again in a moment.'}
          </ErrorAlert>
        ) : null}
      </div>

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
        onCursor={list.setCursor}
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
